type FailureKind = "quota" | "daily-quota" | "busy" | "timeout" | "network" | "missing-model";

interface GeminiFailure {
  kind: FailureKind;
  status?: number;
  cooldownSeconds: number;
}

export interface GeminiCooldown {
  kind: FailureKind;
  until: number;
}

interface ProviderError {
  code?: number;
  status?: string;
  message?: string;
  details?: { retryDelay?: string; violations?: { quotaId?: string; quotaMetric?: string }[] }[];
}

export function classifyGeminiFailure(error: unknown, timedOut = false): GeminiFailure | undefined {
  if (timedOut) return { kind: "timeout", cooldownSeconds: 30 };

  const raw = error as { status?: number; message?: string; code?: string; cause?: { code?: string } } | undefined;
  const message = String(raw?.message || error || "");
  let provider: ProviderError | undefined;
  if (message.startsWith("{")) {
    try {
      provider = JSON.parse(message)?.error;
    } catch {
      // Some transport errors only have a plain message.
    }
  }

  const status = raw?.status || provider?.code;
  const code = provider?.status || "";
  const description = provider?.message || message;
  const details = Array.isArray(provider?.details) ? provider.details : [];
  const delays = details.map((detail) => Number(/^([\d.]+)s$/u.exec(detail?.retryDelay || "")?.[1]));
  delays.push(Number(/\bretry (?:in|after)\s+([\d.]+)\s*s(?:ec(?:onds?)?)?\b/iu.exec(description)?.[1]));
  const retryHint = Math.max(0, ...delays.filter(Number.isFinite));

  if (status && status >= 400 && status < 500 && status !== 404 && status !== 408 && status !== 429) return undefined;
  if (status === 429 || code === "RESOURCE_EXHAUSTED" || (!status && /\b(?:RESOURCE_EXHAUSTED|rate limit|quota exceeded)\b/iu.test(description))) {
    const quotaDescriptions = details.flatMap((detail) => Array.isArray(detail?.violations)
      ? detail.violations.flatMap((violation) => [violation?.quotaId, violation?.quotaMetric]) : []);
    const daily = /per.?day|daily|requests\s*\/\s*day/iu.test([description, ...quotaDescriptions].join(" "));
    return {
      kind: daily ? "daily-quota" : "quota",
      status: status || 429,
      cooldownSeconds: Math.max(1, retryHint || (daily ? 3600 : 15))
    };
  }
  if (status === 404 || code === "NOT_FOUND" || (!status && /\bmodel\b.*\bnot found\b/iu.test(description))) {
    return { kind: "missing-model", status: status || 404, cooldownSeconds: 900 };
  }
  if (status === 408 || status === 504 || code === "DEADLINE_EXCEEDED") {
    return { kind: "timeout", status, cooldownSeconds: Math.max(30, retryHint) };
  }
  if (status === 500 || status === 502 || status === 503 || code === "UNAVAILABLE" ||
      (!status && /\b(?:UNAVAILABLE|high demand|overloaded)\b/iu.test(description))) {
    return { kind: "busy", status, cooldownSeconds: Math.max(30, retryHint) };
  }
  if (status) return undefined;
  if (/^(?:ECONNRESET|ECONNREFUSED|EPIPE|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|EHOSTUNREACH|ENETUNREACH|UND_ERR_(?:CONNECT_TIMEOUT|HEADERS_TIMEOUT|BODY_TIMEOUT|SOCKET))$/u.test(raw?.cause?.code || raw?.code || "") ||
      /fetch failed|network error|socket hang up|timed?\s*out|\btimeout\b/iu.test(description)) {
    return { kind: "network", cooldownSeconds: 5 };
  }
}

const RESPONSES = {
  "quota": { status: 429, code: "RESOURCE_EXHAUSTED", message: "Gemini đang giới hạn tần suất yêu cầu." },
  "daily-quota": { status: 429, code: "GEMINI_DAILY_QUOTA", message: "Gemini báo hết hạn ngạch ngày trên mô hình có thể dùng. Kiểm tra hạn ngạch của dự án trong Google AI Studio." },
  "busy": { status: 503, code: "SERVER_OVERLOADED", message: "Gemini đang quá tải hoặc tạm thời không phục vụ yêu cầu." },
  "timeout": { status: 503, code: "GEMINI_TIMEOUT", message: "Gemini chưa trả lời trong thời gian chờ." },
  "network": { status: 503, code: "GEMINI_NETWORK_ERROR", message: "Máy chủ tạm thời chưa kết nối được với Gemini." },
  "missing-model": { status: 502, code: "GEMINI_MODEL_UNAVAILABLE", message: "Gemini không tìm thấy mô hình đã cấu hình. Kiểm tra mã mô hình và quyền dùng mô hình của dự án." }
} as const;

export class GeminiModelsUnavailable extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter?: number;

  constructor(cooldowns: GeminiCooldown[], now = Date.now()) {
    const temporary = cooldowns
      .filter(({ kind }) => kind !== "missing-model" && kind !== "daily-quota")
      .sort((a, b) => a.until - b.until)[0];
    const kind = temporary?.kind || (cooldowns.some((entry) => entry.kind === "daily-quota") ? "daily-quota" : "missing-model");
    const { status, code, message } = RESPONSES[kind];
    const delay = temporary ? Math.max(1, Math.ceil((temporary.until - now) / 1000)) : undefined;
    super(delay === undefined ? message : `${message} Thử lại sau ${delay} giây.`);
    this.status = status;
    this.code = code;
    this.retryAfter = delay;
  }
}
