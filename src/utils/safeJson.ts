export class ApiResponseFormatError extends Error {
  status: number;
  retryable: boolean;
  retryAfter?: number;

  constructor(message: string, options: { status: number; retryable: boolean; retryAfter?: number }) {
    super(message);
    this.name = "ApiResponseFormatError";
    this.status = options.status;
    this.retryable = options.retryable;
    this.retryAfter = options.retryAfter;
  }
}

export async function parseJsonResponse<T = any>(response: Response): Promise<T> {
  const rawText = await response.text();
  const trimmed = rawText.trim();
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  const looksLikeHtml =
    contentType.includes("text/html") ||
    trimmed.startsWith("<!") ||
    trimmed.toLowerCase().startsWith("<html");

  if (!trimmed) {
    const retryable = response.status === 502 || response.status === 503 || response.status === 504 || response.status === 429 || response.status === 0;
    throw new ApiResponseFormatError(
      retryable
        ? `Máy chủ tạm thời không phản hồi (HTTP ${response.status || "timeout"}). Đang tự động thử lại...`
        : `Máy chủ trả về phản hồi trống (HTTP ${response.status}). Vui lòng thử lại.`,
      { status: response.status, retryable, retryAfter: retryable ? 4 : undefined }
    );
  }

  if (looksLikeHtml) {
    const isTransientGateway =
      response.status === 429 ||
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504 ||
      response.status >= 520;
    throw new ApiResponseFormatError(
      isTransientGateway
        ? `Máy chủ đang quá tải hoặc phản hồi chậm (HTTP ${response.status}). Hệ thống sẽ tự động thử lại sau giây lát.`
        : `Máy chủ trả về trang HTML thay vì dữ liệu JSON (HTTP ${response.status}). Có thể phiên kết nối vừa hết hạn hoặc máy chủ đang khởi động lại — vui lòng tải lại trang (F5) rồi thử lại.`,
      { status: response.status, retryable: isTransientGateway, retryAfter: isTransientGateway ? 5 : undefined }
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const retryable = response.status >= 500 || response.status === 429;
    throw new ApiResponseFormatError(
      retryable
        ? `Máy chủ phản hồi gián đoạn (HTTP ${response.status}). Đang tự động thử lại...`
        : `Không đọc được dữ liệu phản hồi từ máy chủ (HTTP ${response.status}). Vui lòng thử lại.`,
      { status: response.status, retryable, retryAfter: retryable ? 4 : undefined }
    );
  }
}
