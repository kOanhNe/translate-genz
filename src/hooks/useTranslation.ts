import { useState, useRef, useEffect, useCallback } from "react";
import {
  StyleType,
  TrendIntensity,
  EmotionalIntensity,
  ContentSafetyMode,
  CharacterName,
  HonorificTerm,
  CharacterRelationship,
  StoryTerm,
  TranslateResponse,
  TranslationModelChoice
} from "../types";
import type { DetectedTranslationMemory } from "../translationMemory";
import { requestStudioTranslation } from "../services/translationClient";
import { ApiResponseFormatError } from "../utils/safeJson";

interface UseTranslationParams {
  sourceText: string;
  translationModel: TranslationModelChoice;
  includeInsights: boolean;
  updateStoryMemory: boolean;
  translationStyle: StyleType;
  novelGenre: "none" | "auto" | "modern" | "ancient" | "beast" | "abo" | "nien_dai";
  novelPronoun: string;
  customNovelPronoun: string;
  characterNames: CharacterName[];
  honorificTerms?: HonorificTerm[];
  characterRelationships?: CharacterRelationship[];
  glossary: StoryTerm[];
  recentCharacters: string[];
  storySummary?: string;
  storyName?: string;
  onStoryMemoryUpdate?: (update: { plotSummaryUpdate?: string; storyInsight?: string }) => void;
  humanMode: boolean;
  trendIntensity: TrendIntensity;
  emotionalIntensity: EmotionalIntensity;
  contentSafetyMode: ContentSafetyMode;
  enableTtsEmotionTags: boolean;
  enableStoryNarration: boolean;
  onDetectedMemory?: (detected: DetectedTranslationMemory) => void;
  onAddApiLog?: (endpoint: string, status: number | string, message: string, type: "success" | "warn" | "error") => void;
}

export function useTranslation({
  sourceText,
  translationModel,
  includeInsights,
  updateStoryMemory,
  translationStyle,
  novelGenre,
  novelPronoun,
  customNovelPronoun,
  characterNames,
  honorificTerms = [],
  characterRelationships = [],
  glossary,
  recentCharacters,
  storySummary = "",
  storyName = "",
  onStoryMemoryUpdate,
  humanMode,
  trendIntensity,
  emotionalIntensity,
  contentSafetyMode,
  enableTtsEmotionTags,
  enableStoryNarration,
  onDetectedMemory,
  onAddApiLog
}: UseTranslationParams) {
  const [translatedText, setTranslatedText] = useState("");
  const [translationModels, setTranslationModels] = useState<Pick<TranslateResponse, "modelsUsed" | "fallbackModel">>({});
  const [translationExplanation, setTranslationExplanation] = useState("");
  const [storyInsight, setStoryInsight] = useState("");
  const [translateLoading, setTranslateLoading] = useState(false);
  const [subtitleProgress, setSubtitleProgress] = useState("");
  const [translateError, setTranslateError] = useState("");
  const [isQuotaExhausted, setIsQuotaExhausted] = useState(false);
  const [retryCountdown, setRetryCountdown] = useState(0);
  const [detectedCharacters, setDetectedCharacters] = useState<CharacterName[]>([]);
  const [detectedHonorifics, setDetectedHonorifics] = useState<HonorificTerm[]>([]);
  const [detectedRelationships, setDetectedRelationships] = useState<CharacterRelationship[]>([]);
  const [detectedTerms, setDetectedTerms] = useState<StoryTerm[]>([]);

  const autoRetryAttemptedRef = useRef(false);
  const handleTranslateRef = useRef<() => void>(() => {});
  const abortControllerRef = useRef<AbortController | null>(null);

  const logApi = useCallback(
    (endpoint: string, status: number | string, message: string, type: "success" | "warn" | "error") => {
      onAddApiLog?.(endpoint, status, message, type);
    },
    [onAddApiLog]
  );

  const cancelTranslation = useCallback(() => {
    const active = abortControllerRef.current;
    abortControllerRef.current = null;
    active?.abort();
    setTranslateLoading(false);
    setSubtitleProgress("");
    setIsQuotaExhausted(false);
    setRetryCountdown(0);
  }, []);

  useEffect(() => () => abortControllerRef.current?.abort(), []);

  const resetTranslation = useCallback(() => {
    cancelTranslation();
    setTranslatedText("");
    setTranslationModels({});
    setTranslationExplanation("");
    setStoryInsight("");
    setTranslateError("");
    setDetectedCharacters([]);
    setDetectedHonorifics([]);
    setDetectedRelationships([]);
    setDetectedTerms([]);
  }, [cancelTranslation]);

  const handleStopTranslate = useCallback(() => {
    cancelTranslation();
    logApi("/api/translate", "ABORT", "Đã dừng tiến trình dịch thuật theo yêu cầu của người dùng", "warn");
    setTranslateError("Đã dừng quá trình dịch thuật theo yêu cầu.");
  }, [cancelTranslation, logApi]);

  const startRetryTimer = useCallback((seconds?: number, message?: string) => {
    if (autoRetryAttemptedRef.current) {
      setIsQuotaExhausted(false);
      setTranslateLoading(false);
      setTranslateError(message || "Mô hình dịch vẫn chưa sẵn sàng. Hãy thử lại sau.");
      logApi("/api/translate", "RETRY", "Đã dừng sau một lần thử lại tự động", "warn");
      return;
    }
    autoRetryAttemptedRef.current = true;
    setIsQuotaExhausted(true);
    const count = typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 5;
    setRetryCountdown(count);
  }, [logApi]);

  const handleTranslate = useCallback(async (options?: { forceRetry?: boolean }) => {
    if (options?.forceRetry) {
      autoRetryAttemptedRef.current = false;
    }
    if (!sourceText.trim()) return;

    if (abortControllerRef.current && !options?.forceRetry) {
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setTranslateLoading(true);
    setSubtitleProgress("");
    setTranslateError("");
    setTranslatedText("");
    setTranslationModels({});
    setTranslationExplanation("");
    setStoryInsight("");
    setIsQuotaExhausted(false);

    let quotaHit = false;

    try {
      const { response, data } = await requestStudioTranslation({
        text: sourceText,
        translationModel,
        sourceLang: "zh",
        targetLang: "vi",
        includeInsights,
        updateStoryMemory,
        style: translationStyle,
        novelGenre,
        novelPronoun: novelPronoun === "custom" ? customNovelPronoun : novelPronoun,
        characterNames,
        honorificTerms,
        characterRelationships,
        glossary,
        recentCharacters,
        storySummary,
        storyName,
        humanMode,
        trendIntensity,
        emotionalIntensity,
        contentSafetyMode,
        enableTtsEmotionTags,
        enableStoryNarration
      }, controller.signal, (part, total, retryAfter) => {
        if (retryAfter) {
          const target = total > 1 ? `phần ${part}/${total}` : "yêu cầu";
          const message = `OpenAI giới hạn tần suất. Đang chờ ${retryAfter} giây để thử lại ${target}…`;
          setSubtitleProgress(message);
          logApi("/api/translate", 429, message, "warn");
        } else {
          setSubtitleProgress(total > 1 ? `Đang dịch phần ${part}/${total}…` : "");
        }
      });
      if (abortControllerRef.current !== controller || controller.signal.aborted) return;
      const errText = String(data.error || "");
      const isDailyExhausted =
        data.code === "GEMINI_DAILY_QUOTA" ||
        errText.includes("1,500 lượt/ngày") ||
        errText.includes("hết lượt/ngày") ||
        errText.includes("hết giới hạn 1,500");

      if (isDailyExhausted) {
        logApi("/api/translate", 429, "Gemini báo hết hạn ngạch ngày", "error");
        setTranslateError(errText || "Gemini báo hết hạn ngạch ngày. Kiểm tra hạn ngạch của dự án trong Google AI Studio.");
        return;
      }

      // OpenAI rate limits have already been handled for the failed request.
      const isExhausted = data.code !== "OPENAI_RATE_LIMIT" && (
        response.status === 429 ||
        response.status === 503 ||
        data.code === "RESOURCE_EXHAUSTED" ||
        data.code === "SERVER_OVERLOADED"
      );

      if (isExhausted) {
        logApi("/api/translate", response.status || 503, `Máy chủ AI bận/tải cao - Đang chuẩn bị thử lại sau ${data.retryAfter || 4}s`, "warn");
        quotaHit = true;
        startRetryTimer(data.retryAfter, errText);
        return;
      }

      if (!response.ok) {
        const message = errText || "Gặp sự cố kết nối dịch thuật.";
        logApi("/api/translate", response.status, message, "error");
        setTranslateError(message);
        return;
      }

      if (data.status === "success") {
        if (typeof data.translatedText !== "string" || !data.translatedText.trim()) {
          throw new Error("Máy chủ trả phản hồi thành công nhưng thiếu nội dung bản dịch.");
        }
        setTranslatedText(data.translatedText);
        setTranslationModels({ modelsUsed: data.modelsUsed, fallbackModel: data.fallbackModel });
        setTranslationExplanation(typeof data.explanation === "string" ? data.explanation : "");

        const pending = data.untranslatedLineCount || 0;
        if (pending > 0) {
          const note = `Còn ${pending} dòng lẫn chữ gốc sau khi sửa. Kiểm tra các dòng này hoặc thử dịch lại.`;
          logApi("/api/translate", 200, note, "warn");
          setTranslateError(note);
          return;
        }
        logApi("/api/translate", 200, data.cached ? "Dùng lại bản dịch đã có" : "Đã dịch sang tiếng Việt", "success");

        if (data.storyInsight) {
          setStoryInsight(data.storyInsight);
        }

        // Notify story memory update callback if present
        if (data.plotSummaryUpdate || data.storyInsight) {
          onStoryMemoryUpdate?.({
            plotSummaryUpdate: data.plotSummaryUpdate,
            storyInsight: data.storyInsight
          });
        }

        const result: TranslateResponse = data;
        const detected = {
          detectedCharacters: Array.isArray(result.detectedCharacters) ? result.detectedCharacters : [],
          detectedHonorifics: Array.isArray(result.detectedHonorifics) ? result.detectedHonorifics : [],
          detectedRelationships: Array.isArray(result.detectedRelationships) ? result.detectedRelationships : [],
          detectedTerms: Array.isArray(result.detectedTerms) ? result.detectedTerms : [],
          recentCharacters: Array.isArray(result.recentCharacters) ? result.recentCharacters : []
        };
        setDetectedCharacters(detected.detectedCharacters);
        setDetectedHonorifics(detected.detectedHonorifics);
        setDetectedRelationships(detected.detectedRelationships);
        setDetectedTerms(detected.detectedTerms);
        onDetectedMemory?.(detected);
      } else {
        logApi("/api/translate", "FAIL", "Unknown response structure", "error");
        throw new Error("Không thể thực hiện bản dịch.");
      }
    } catch (err: any) {
      if (abortControllerRef.current !== controller || controller.signal.aborted) return;
      const errMessage = err.message || "";
      if (err instanceof ApiResponseFormatError && err.retryable) {
        const retrySecs = err.retryAfter || 5;
        logApi("/api/translate", err.status || 503, `Máy chủ đang phản hồi chậm/khởi động lại - Tự thử lại sau ${retrySecs}s`, "warn");
        quotaHit = true;
        startRetryTimer(retrySecs);
        return;
      }

      logApi("/api/translate", "NET_ERR", errMessage || "Translation failed", "error");
      setTranslateError(errMessage || "Đã xảy ra lỗi dịch thuật. Hãy thử lại.");
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setSubtitleProgress("");
        if (!quotaHit) setTranslateLoading(false);
      }
    }
  }, [
    sourceText,
    translationModel,
    includeInsights,
    updateStoryMemory,
    translationStyle,
    novelGenre,
    novelPronoun,
    customNovelPronoun,
    characterNames,
    honorificTerms,
    characterRelationships,
    glossary,
    recentCharacters,
    storySummary,
    storyName,
    onStoryMemoryUpdate,
    humanMode,
    trendIntensity,
    emotionalIntensity,
    contentSafetyMode,
    enableTtsEmotionTags,
    enableStoryNarration,
    onDetectedMemory,
    logApi,
    startRetryTimer
  ]);

  handleTranslateRef.current = handleTranslate;

  // Immediate retry action for manual trigger
  const handleImmediateRetry = useCallback(() => {
    autoRetryAttemptedRef.current = false;
    setIsQuotaExhausted(false);
    setRetryCountdown(0);
    handleTranslate({ forceRetry: true });
  }, [handleTranslate]);

  // Automatic retry effect
  useEffect(() => {
    if (!isQuotaExhausted || retryCountdown <= 0) return;

    const timer = setTimeout(() => {
      if (retryCountdown <= 1) {
        setRetryCountdown(0);
        setIsQuotaExhausted(false);
        setTranslateLoading(true);
        logApi("/api/translate", "RETRY", "Thực hiện tự động dịch lại...", "success");
        handleTranslateRef.current();
      } else {
        setRetryCountdown(prev => prev - 1);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [isQuotaExhausted, retryCountdown, logApi]);

  return {
    translatedText,
    translationModels,
    setTranslatedText,
    translationExplanation,
    setTranslationExplanation,
    storyInsight,
    setStoryInsight,
    translateLoading,
    subtitleProgress,
    translateError,
    setTranslateError,
    isQuotaExhausted,
    retryCountdown,
    detectedCharacters,
    setDetectedCharacters,
    detectedHonorifics,
    setDetectedHonorifics,
    detectedRelationships,
    setDetectedRelationships,
    detectedTerms,
    setDetectedTerms,
    handleTranslate,
    handleStopTranslate,
    handleImmediateRetry,
    resetTranslation
  };
}
