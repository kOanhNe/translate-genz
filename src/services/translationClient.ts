import { readSubtitle, sameSubtitleStructure, subtitleRequests } from "../subtitles";
import {
  mergeDetectedCharacters, mergeDetectedHonorifics, mergeDetectedRelationships, mergeStoryTerms,
  type CharacterName, type CharacterRelationship, type HonorificTerm, type StoryTerm, type TranslateResponse,
  type TranslationModelChoice, type TranslationModelOption, type TranslationModelUsed
} from "../types";
import type { DetectedTranslationMemory } from "../translationMemory";
import { ApiResponseFormatError, parseJsonResponse } from "../utils/safeJson";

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

type ApiTranslation = TranslateResponse & { error?: string; code?: string; retryAfter?: number; cached?: boolean };

const MAX_OPENAI_RETRIES_PER_REQUEST = 2;
const MAX_OPENAI_RETRY_WAIT_SECONDS = 120;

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
  const response = await fetch("/api/translate", {
    method: "POST",
    signal,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body)
  });
  try {
    return { response, data: await parseJsonResponse<ApiTranslation>(response) };
  } catch (error) {
    if (!(error instanceof ApiResponseFormatError) || !error.html || error.status !== 200) throw error;
    if (await hasTranslationBackend(signal)) {
      throw new ApiResponseFormatError("Kết nối dịch bị gián đoạn mặc dù backend vẫn phản hồi. Đang thử lại sau giây lát.", {
        status: 502, retryable: true, retryAfter: 5
      });
    }
    throw new Error("Trang hiện tại trả giao diện HTML cho API dịch. Mở lại bản chạy có backend hoặc khởi động dự án bằng npm run dev.");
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
  onProgress: (retryAfter?: number) => void
) {
  let waitedSeconds = 0;
  for (let retries = 0; ; retries++) {
    signal.throwIfAborted();
    onProgress();
    const result = await postTranslation(body, signal);
    if (result.response.status !== 429 || result.data.code !== "OPENAI_RATE_LIMIT" ||
        retries >= MAX_OPENAI_RETRIES_PER_REQUEST) return result;

    const hint = result.data.retryAfter;
    const delay = typeof hint === "number" && Number.isFinite(hint) && hint > 0
      ? Math.ceil(hint)
      : Math.ceil(20 * 2 ** retries + Math.random());
    if (waitedSeconds + delay > MAX_OPENAI_RETRY_WAIT_SECONDS) return result;

    waitedSeconds += delay;
    onProgress(delay);
    await waitForRetry(delay, signal);
  }
}

export async function requestStudioTranslation(
  request: TranslationRequest,
  signal: AbortSignal,
  onBatch: (part: number, total: number, retryAfter?: number) => void
) {
  const plan = subtitleRequests(request.text);
  if (!plan) return requestTranslation(request, signal, (retryAfter) => onBatch(1, 1, retryAfter));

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
    }, signal, (retryAfter) => onBatch(index + 1, batches.length, retryAfter));

    if (!response.ok || data.status !== "success") return { response, data };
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
