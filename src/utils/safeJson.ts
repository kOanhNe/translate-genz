export class ApiResponseFormatError extends Error {
  status: number;
  retryable: boolean;
  retryAfter?: number;
  html: boolean;

  constructor(message: string, options: { status: number; retryable: boolean; retryAfter?: number; html?: boolean }) {
    super(message);
    this.name = "ApiResponseFormatError";
    this.status = options.status;
    this.retryable = options.retryable;
    this.retryAfter = options.retryAfter;
    this.html = options.html === true;
  }
}

export function retryAfterSeconds(response: Response): number | undefined {
  const value = response.headers.get("retry-after")?.trim();
  if (!value) return;
  const numeric = Number(value);
  const seconds = Number.isFinite(numeric) ? numeric : (Date.parse(value) - Date.now()) / 1000;
  if (Number.isFinite(seconds) && seconds >= 0) return Math.max(1, Math.ceil(seconds));
}

export async function parseJsonResponse<T extends object = Record<string, unknown>>(response: Response): Promise<T> {
  const rawText = await response.text();
  const trimmed = rawText.trim();
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  const looksLikeHtml =
    contentType.includes("text/html") ||
    trimmed.startsWith("<!") ||
    trimmed.toLowerCase().startsWith("<html");
  const status = response.status;
  const retryable = [0, 408, 429, 500, 502, 503, 504].includes(status) || status >= 520;
  const options = { status, retryable, retryAfter: retryable ? retryAfterSeconds(response) ?? 5 : undefined };

  if (!trimmed) {
    throw new ApiResponseFormatError(
      `API trả về phản hồi trống (HTTP ${status}).`,
      options
    );
  }

  if (looksLikeHtml) {
    throw new ApiResponseFormatError(
      `API trả về trang HTML (HTTP ${status}).`,
      { ...options, html: true }
    );
  }

  try {
    const data: unknown = JSON.parse(trimmed);
    if (data && typeof data === "object" && !Array.isArray(data)) return data as T;
  } catch {
    // Handled with other invalid API responses below.
  }
  throw new ApiResponseFormatError(
    `API trả về phản hồi không hợp lệ (HTTP ${status}).`,
    options
  );
}
