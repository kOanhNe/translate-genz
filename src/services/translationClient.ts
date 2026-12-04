import { readSubtitle, sameSubtitleStructure, subtitleRequests } from "../subtitles";
import {
  mergeDetectedCharacters, mergeDetectedHonorifics, mergeDetectedRelationships, mergeStoryTerms,
  type CharacterName, type CharacterRelationship, type HonorificTerm, type StoryTerm, type TranslateResponse,
  type TranslationModelChoice, type TranslationModelOption, type TranslationModelUsed
} from "../types";
import type { DetectedTranslationMemory } from "../translationMemory";
import { ApiResponseFormatError, parseJsonResponse, retryAfterSeconds } from "../utils/safeJson";

interface TranslationRequest extends Record<string, unknown> {
  text: string;
  translationModel: TranslationModelChoice;
  characterNames: CharacterName[];
  honorificTerms: HonorificTerm[];
  characterRelationships: CharacterRelationship[];
  glossary: StoryTerm[];
  recentCharacters: string[];
  includeInsights: boolean;
  updateStoryMemory: boolean;
}

type ApiTranslation = TranslateResponse & {
  error?: string;
  code?: string;
  retryAfter?: number;
  cached?: boolean;
  httpStatus?: number;
};

const MAX_RETRY_WAIT_SECONDS = 120;

export class TranslationApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly retryAfter?: number
  ) {
    super(message);
  }

  get retryable() {
    if (this.code === "GEMINI_DAILY_QUOTA" || this.code === "OPENAI_QUOTA" ||
        /1,500 lượt\/ngày|hết lượt\/ngày|hết giới hạn 1,500/u.test(this.message)) return false;
    return [408, 429, 503, 504].includes(this.status) ||
      this.code === "RESOURCE_EXHAUSTED" || this.code === "SERVER_OVERLOADED";
  }
}

interface TranslationRetry {
  seconds: number;
  status: number;
  message: string;
}

export async function loadTranslationModels(signal: AbortSignal): Promise<TranslationModelOption[]> {
  const response = await fetch("/api/translation/models", {
    headers: { Accept: "application/json" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(5_000)])
  });
  if (!response.ok) return [];
  const { options } = await parseJsonResponse<{ options: TranslationModelOption[] }>(response);
  return Array.isArray(options) ? options : [];
}

async function hasTranslationBackend(signal: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch("/api/health", {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.any([signal, AbortSignal.timeout(5_000)])
    });
    return response.ok && (await parseJsonResponse<{ status: string }>(response)).status === "ok";
  } catch {
    signal.throwIfAborted();
    return false;
  }
}

async function postTranslation(body: TranslationRequest, signal: AbortSignal) {
  try {
    const response = await fetch("/api/translate", {
      method: "POST",
      signal,
      credentials: "same-origin",
      redirect: "manual",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-Translation-Client": "studio" },
      body: JSON.stringify(body)
    });
    if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
      throw new ApiResponseFormatError(
        "API dịch bị chuyển hướng. Hãy mở lại trang xem trước và đăng nhập nếu được yêu cầu.",
        { status: response.status, retryable: false }
      );
    }
    const data = await parseJsonResponse<ApiTranslation>(response);
    const reportedStatus = data.httpStatus;
    const status = response.ok && Number.isInteger(reportedStatus) && reportedStatus >= 400 && reportedStatus < 600
      ? reportedStatus
      : response.status;
    if (!response.ok || status >= 400 || data.status !== "success") {
      const message = typeof data.error === "string" && data.error.trim()
        ? data.error
        : `API chưa trả được bản dịch (HTTP ${status}).`;
      throw new TranslationApiError(message, status, data.code, data.retryAfter ?? retryAfterSeconds(response));
    }
    return { response, data };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof TypeError) {
      throw new ApiResponseFormatError("Kết nối với máy chủ dịch bị gián đoạn.", {
        status: 0, retryable: true, retryAfter: 5
      });
    }
    if (!(error instanceof ApiResponseFormatError) || !error.html || error.status !== 200) throw error;
    if (await hasTranslationBackend(signal)) {
      throw new ApiResponseFormatError("API dịch trả HTML (HTTP 200) dù máy chủ vẫn phản hồi kiểm tra kết nối.", {
        status: 200, retryable: true, retryAfter: 5, html: true
      });
    }
    throw new ApiResponseFormatError(
      "API dịch trả HTML (HTTP 200) và không xác nhận được máy chủ dịch. Hãy mở lại bản xem trước.",
      { status: 200, retryable: false, html: true }
    );
  }
}

function waitForRetry(seconds: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, seconds * 1000);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", abort, { once: true });
  });
}

async function requestTranslation(
  body: TranslationRequest,
  signal: AbortSignal,
  onProgress: (retry?: TranslationRetry) => void
) {
  let waitedSeconds = 0;
  for (let retries = 0; ; retries++) {
    signal.throwIfAborted();
    onProgress();
    try {
      return await postTranslation(body, signal);
    } catch (error) {
      if (!(error instanceof TranslationApiError || error instanceof ApiResponseFormatError) || !error.retryable) throw error;
      const openAIRateLimit = error instanceof TranslationApiError && error.code === "OPENAI_RATE_LIMIT";
      if (retries >= (openAIRateLimit ? 2 : 1)) throw error;

      const hint = error.retryAfter;
      const delay = typeof hint === "number" && Number.isFinite(hint) && hint > 0
        ? Math.ceil(hint)
        : openAIRateLimit ? Math.ceil(20 * 2 ** retries + Math.random()) : 5;
      if (waitedSeconds + delay > MAX_RETRY_WAIT_SECONDS) throw error;

      waitedSeconds += delay;
      onProgress({ seconds: delay, status: error.status, message: error.message });
      await waitForRetry(delay, signal);
    }
  }
}

export async function requestStudioTranslation(
  request: TranslationRequest,
  signal: AbortSignal,
  onBatch: (part: number, total: number, retry?: TranslationRetry) => void
) {
  const plan = subtitleRequests(request.text);
  if (!plan) return requestTranslation(request, signal, (retry) => onBatch(1, 1, retry));

  const { parts, batches } = plan;
  let context = "";
  let cached = true;
  let untranslatedLineCount = 0;
  let fallbackModel: string | undefined;
  const modelsUsed = new Map<string, TranslationModelUsed>();
  const learned: DetectedTranslationMemory = {
    detectedCharacters: [], detectedHonorifics: [], detectedRelationships: [], detectedTerms: [], recentCharacters: []
  };

  for (const [index, batch] of batches.entries()) {
    const final = index + 1 === batches.length;
    const nextSource = batches[index + 1]?.lines.slice(0, 3).map(({ text }) => text).join("\n");
    const { response, data } = await requestTranslation({
      ...request,
      text: batch.text,
      translationModel: fallbackModel ? `openai:${fallbackModel}` : request.translationModel,
      characterNames: mergeDetectedCharacters(request.characterNames, learned.detectedCharacters),
      honorificTerms: mergeDetectedHonorifics(request.honorificTerms, learned.detectedHonorifics),
      characterRelationships: mergeDetectedRelationships(request.characterRelationships, learned.detectedRelationships),
      glossary: mergeStoryTerms(request.glossary, learned.detectedTerms),
      recentCharacters: learned.recentCharacters.length ? learned.recentCharacters : request.recentCharacters,
      includeInsights: final && request.includeInsights,
      updateStoryMemory: final && request.updateStoryMemory,
      fullContext: [context, nextSource && `[Lời thoại ngay sau phần này]\n${nextSource}`].filter(Boolean).join("\n")
    }, signal, (retry) => onBatch(index + 1, batches.length, retry));

    if (typeof data.translatedText !== "string" || !sameSubtitleStructure(batch.text, data.translatedText)) {
      throw new Error(`Phụ đề phần ${index + 1}/${batches.length} bị đổi bố cục. Hãy thử dịch lại.`);
    }

    cached &&= Boolean(data.cached);
    fallbackModel ||= data.fallbackModel;
    for (const model of data.modelsUsed || []) modelsUsed.set(`${model.provider}:${model.model}`, model);
    untranslatedLineCount += data.untranslatedLineCount || 0;
    const translated = readSubtitle(data.translatedText).cues.flatMap(({ lines }) => lines.map(({ text }) => text));
    batch.lines.forEach(({ index: position }, offset) => { parts[position] = translated[offset]; });
    const last = Math.max(0, batch.lines.length - 4);
    context = "[Lời thoại vừa dịch]\n" + batch.lines.slice(last)
      .map(({ text }, offset) => `${text} → ${translated[last + offset]}`).join("\n");

    learned.detectedCharacters = mergeDetectedCharacters(learned.detectedCharacters, data.detectedCharacters || []);
    learned.detectedHonorifics = mergeDetectedHonorifics(learned.detectedHonorifics, data.detectedHonorifics || []);
    learned.detectedRelationships = mergeDetectedRelationships(learned.detectedRelationships, data.detectedRelationships || []);
    learned.detectedTerms = mergeStoryTerms(learned.detectedTerms, data.detectedTerms || []);
    if (data.recentCharacters?.length) learned.recentCharacters = data.recentCharacters;

    if (final) {
      return {
        response,
        data: {
          ...data,
          ...learned,
          cached,
          modelsUsed: [...modelsUsed.values()],
          fallbackModel,
          translatedText: parts.join(""),
          untranslatedLineCount: untranslatedLineCount || undefined
        }
      };
    }
  }
  throw new Error("Không tìm thấy phần phụ đề cần dịch.");
}
