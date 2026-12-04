import type { Schema } from "@google/genai";
import { TranslationOutputError } from "./translationReview";

const DEFAULT_MODELS = ["gpt-6-luna", "gpt-6.2-sol"];

export function configuredOpenAIModels(value: string | undefined): string[] {
  const models = value?.split(",").map((model) => model.trim()).filter(Boolean);
  return models?.length ? [...new Set(models)] : DEFAULT_MODELS;
}

// Structured Outputs requires every property to be present. Use null for optional fields.
function structuredSchema(schema: Schema): Record<string, unknown> {
  const result: Record<string, unknown> = { type: schema.type?.toLowerCase() };
  if (schema.description) result.description = schema.description;
  if (schema.enum) result.enum = schema.enum;
  if (schema.items) result.items = structuredSchema(schema.items);
  if (schema.properties) {
    const required = new Set(schema.required);
    result.properties = Object.fromEntries(Object.entries(schema.properties).map(([key, property]) => {
      const field = structuredSchema(property);
      return [key, required.has(key) ? field : { anyOf: [field, { type: "null" }] }];
    }));
    result.required = Object.keys(schema.properties);
    result.additionalProperties = false;
  }
  return result;
}

export class OpenAITranslationError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly retryAfter?: number
  ) {
    super(message);
  }
}

interface OpenAIResponse {
  status?: string;
  error?: { code?: string; type?: string } | null;
  incomplete_details?: { reason?: string } | null;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
}

const quotaErrors = new Map([
  ["credit_balance_exhausted", "Số dư OpenAI API đã hết. Kiểm tra tín dụng trong mục Billing của OpenAI Platform."],
  ["api_key_spend_limit_exceeded", "Khóa OpenAI đã chạm giới hạn chi tiêu tháng. Kiểm tra mức giới hạn trong mục API Keys."],
  ["project_spend_limit_exceeded", "Dự án OpenAI đã chạm giới hạn chi tiêu tháng. Kiểm tra mục Limits của dự án."],
  ["organization_spend_limit_exceeded", "Tổ chức OpenAI đã chạm giới hạn chi tiêu tháng. Kiểm tra mục Limits của tổ chức."],
  ["organization_usage_limit_exceeded", "Tổ chức đã chạm hạn mức sử dụng do OpenAI cấp. Kiểm tra mục Limits của tổ chức."],
  ["insufficient_quota", "OpenAI API đã hết hạn mức. Kiểm tra thanh toán và hạn mức của dự án OpenAI."],
  ["billing_hard_limit_reached", "OpenAI API đã chạm giới hạn chi tiêu. Kiểm tra mục Billing và Limits."]
]);

function resetSeconds(value: string) {
  // OpenAI may send component durations such as 6m0s or 1s250ms.
  if (!/^(?:\d+(?:\.\d+)?(?:ms|s|m|h))+$/u.test(value)) return 0;
  const unitSeconds = { h: 3600, m: 60, s: 1, ms: 0.001 };
  return [...value.matchAll(/(\d+(?:\.\d+)?)(ms|s|m|h)/gu)].reduce(
    (duration, [, amount, unit]) => duration + Number(amount) * unitSeconds[unit as keyof typeof unitSeconds], 0
  );
}

function retryDelay(response: Response): number | undefined {
  const { headers } = response;
  const retryAfter = headers.get("retry-after")?.trim();
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const delay = Number.isFinite(seconds) ? seconds : (Date.parse(retryAfter) - Date.now()) / 1000;
    if (Number.isFinite(delay) && delay >= 0) return Math.max(1, Math.ceil(delay));
  }

  if (response.status !== 429) return;
  const limits = ["requests", "tokens", "project-tokens"].map((kind) => ({
    remaining: headers.get(`x-ratelimit-remaining-${kind}`)?.trim(),
    reset: resetSeconds(headers.get(`x-ratelimit-reset-${kind}`)?.trim() || "")
  }));
  const exhausted = limits.filter(({ remaining }) => remaining === "0");
  const reset = Math.max(...(exhausted.length ? exhausted : limits).map(({ reset }) => reset), 0);
  if (Number.isFinite(reset) && reset > 0) return Math.ceil(reset);
}

function openAIRequestError(response: Response, data: OpenAIResponse | null) {
  const { code, type } = data?.error || {};
  const quotaMessage = quotaErrors.get(code || "") || quotaErrors.get(type || "");
  if (quotaMessage) {
    return new OpenAITranslationError(quotaMessage, 502, "OPENAI_QUOTA");
  }
  if (code === "model_not_found" || type === "model_not_found" || response.status === 404) {
    return new OpenAITranslationError("Dự án OpenAI chưa dùng được mô hình đã chọn. Hãy kiểm tra quyền hoặc chọn mô hình khác.", 502, "OPENAI_MODEL_UNAVAILABLE");
  }
  if (response.status === 401 || response.status === 403) {
    return new OpenAITranslationError("OpenAI từ chối khóa API hoặc quyền truy cập của dự án. Kiểm tra OPENAI_API_KEY trên máy chủ.", 502, "OPENAI_AUTH");
  }
  if (response.status === 429) {
    const delay = retryDelay(response);
    const message = delay
      ? `OpenAI đang giới hạn tần suất yêu cầu. Hãy thử lại sau ${delay} giây.`
      : "OpenAI đang giới hạn số lượt gọi hoặc số token. Hãy thử lại sau.";
    return new OpenAITranslationError(message, 429, "OPENAI_RATE_LIMIT", delay);
  }
  if (response.status === 408 || response.status >= 500) {
    return new OpenAITranslationError("OpenAI đang bận hoặc tạm thời không phản hồi.", 503, "OPENAI_UNAVAILABLE", retryDelay(response) ?? 5);
  }
  return new OpenAITranslationError("OpenAI từ chối yêu cầu dịch. Kiểm tra mô hình có hỗ trợ Structured Outputs.", 502, "OPENAI_REQUEST_ERROR");
}

interface OpenAITranslationRequest {
  apiKey: string;
  model: string;
  contents: string;
  instructions: string;
  schema: Schema;
  signal: AbortSignal;
}

export async function generateOpenAITranslation({
  apiKey, model, contents, instructions, schema, signal
}: OpenAITranslationRequest): Promise<{ text: string }> {
  const baseUrl = process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1";
  const timeout = AbortSignal.timeout(60_000);
  const body = JSON.stringify({
    model,
    instructions,
    input: contents,
    store: false,
    ...(DEFAULT_MODELS.includes(model) ? { reasoning: { effort: "low" } } : {}),
    text: {
      format: {
        type: "json_schema",
        name: "translation",
        strict: true,
        schema: structuredSchema(schema)
      }
    }
  });

  let response: Response;
  let data: OpenAIResponse | null;
  try {
    response = await fetch(`${baseUrl.replace(/\/+$/u, "")}/responses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body,
      redirect: "error",
      signal: AbortSignal.any([signal, timeout])
    });
    data = await response.json().catch((error: unknown) => {
      if (error instanceof SyntaxError) return null;
      throw error;
    });
  } catch {
    signal.throwIfAborted();
    if (timeout.aborted) {
      throw new OpenAITranslationError("OpenAI chưa trả lời trong thời gian chờ.", 503, "OPENAI_TIMEOUT", 5);
    }
    throw new OpenAITranslationError("Máy chủ tạm thời chưa kết nối được với OpenAI.", 503, "OPENAI_NETWORK_ERROR", 5);
  }
  signal.throwIfAborted();
  if (!response.ok) throw openAIRequestError(response, data);

  const content = Array.isArray(data?.output)
    ? data.output.flatMap((item) => item?.type === "message" && Array.isArray(item.content) ? item.content : [])
    : [];
  if (data?.incomplete_details?.reason === "content_filter" || content.some((part) => part?.type === "refusal")) {
    throw new TranslationOutputError("OpenAI đã chặn nội dung của đoạn này theo bộ lọc an toàn.");
  }
  if (data?.status === "incomplete") {
    throw new TranslationOutputError("OpenAI dừng khi bản dịch còn dang dở. Hãy thử dịch đoạn ngắn hơn.");
  }
  if (data?.status !== "completed") {
    throw new TranslationOutputError("OpenAI chưa trả được bản dịch đầy đủ. Hãy thử lại.");
  }
  return { text: content.filter((part) => part?.type === "output_text").map((part) => part.text).join("") };
}
