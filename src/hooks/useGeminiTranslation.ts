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
  TranslateResponse
} from "../types";
import type { DetectedTranslationMemory } from "../translationMemory";
import { ApiResponseFormatError, parseJsonResponse } from "../utils/safeJson";

export interface UseGeminiTranslationParams {
  sourceText: string;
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

export function useGeminiTranslation({
  sourceText,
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
}: UseGeminiTranslationParams) {
  const [translatedText, setTranslatedText] = useState("");
  const [translationExplanation, setTranslationExplanation] = useState("");
  const [storyInsight, setStoryInsight] = useState("");
  const [translateLoading, setTranslateLoading] = useState(false);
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
    setIsQuotaExhausted(false);
    setRetryCountdown(0);
  }, []);

  useEffect(() => () => abortControllerRef.current?.abort(), []);

  const resetTranslation = useCallback(() => {
    cancelTranslation();
    setTranslatedText("");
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

  const startRetryTimer = useCallback((seconds?: number) => {
    if (autoRetryAttemptedRef.current) {
      setIsQuotaExhausted(false);
      setTranslateLoading(false);
      setTranslateError("Máy chủ đang bận (hết hạn ngạch tạm thời). Vui lòng chờ một lát rồi bấm Thử lại.");
      logApi("/api/translate", 429, "Auto-retry limit reached (1x) - đã dừng để tránh spam quota", "warn");
      return;
    }
    autoRetryAttemptedRef.current = true;
    setIsQuotaExhausted(true);
    const count = seconds && seconds > 0 ? Math.min(seconds, 60) : 5;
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
    setTranslateError("");
    setTranslatedText("");
    setTranslationExplanation("");
    setStoryInsight("");
    setIsQuotaExhausted(false);

    let quotaHit = false;

    try {
      const response = await fetch("/api/translate", {
        method: "POST",
        signal: controller.signal,
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          text: sourceText,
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
        })
      });

      const data = await parseJsonResponse<TranslateResponse & {
        error?: string;
        code?: string;
        retryAfter?: number;
        cached?: boolean;
      }>(response);
      if (abortControllerRef.current !== controller || controller.signal.aborted) return;
      const errText = String(data.error || "");
      const isDailyExhausted =
        errText.includes("1,500 lượt/ngày") ||
        errText.includes("hết lượt/ngày") ||
        errText.includes("hết giới hạn 1,500");

      if (isDailyExhausted) {
        logApi("/api/translate", 429, "Hết hạn ngạch ngày (1,500 lượt/ngày)", "error");
        setTranslateError(data.error || "Tài khoản API Key đã dùng hết 1,500 lượt/ngày của gói miễn phí hôm nay. Hạn ngạch sẽ được Google tự động làm mới vào ngày mai.");
        return;
      }

      const isExhausted =
        response.status === 429 ||
        response.status === 503 ||
        data.code === "RESOURCE_EXHAUSTED" ||
        data.code === "SERVER_OVERLOADED" ||
        String(data.error).includes("SERVER_OVERLOADED") ||
        String(data.error).includes("RESOURCE_EXHAUSTED") ||
        String(data.error).includes("503") ||
        String(data.error).includes("UNAVAILABLE") ||
        String(data.error).includes("high demand") ||
        String(data.error).includes("quá tải") ||
        String(data.error).includes("Quota exceeded") ||
        String(data.error).toLowerCase().includes("rate limit") ||
        String(data.error).toLowerCase().includes("quota limit") ||
        String(data.error).includes("exhausted");

      if (isExhausted) {
        logApi("/api/translate", response.status || 503, `Máy chủ AI bận/tải cao - Đang chuẩn bị thử lại sau ${data.retryAfter || 4}s`, "warn");
        quotaHit = true;
        startRetryTimer(data.retryAfter);
        return;
      }

      if (!response.ok) {
        logApi("/api/translate", response.status, data.error || "Error", "error");
        throw new Error(data.error || "Gặp sự cố kết nối dịch thuật.");
      }

      if (data.status === "success") {
        if (typeof data.translatedText !== "string" || !data.translatedText.trim()) {
          throw new Error("Máy chủ trả phản hồi thành công nhưng thiếu nội dung bản dịch.");
        }
        setTranslatedText(data.translatedText);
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
      const isHardQuota =
        errMessage.includes("Bạn đã vượt quá giới hạn") ||
        errMessage.includes("hạn ngạch") ||
        errMessage.includes("hết lượt sử dụng") ||
        errMessage.includes("tài khoản API Key") ||
        errMessage.includes("Google AI Studio");

      if (isHardQuota) {
        logApi("/api/translate", 429, "Hard Quota Exhausted - Drained API key detected", "error");
        setTranslateError(errMessage || "Tài khoản API Key của bạn đã hết giới hạn sử dụng trong ngày.");
        return;
      }

      if (err instanceof ApiResponseFormatError && err.retryable) {
        const retrySecs = err.retryAfter || 5;
        logApi("/api/translate", err.status || 503, `Máy chủ đang phản hồi chậm/khởi động lại - Tự thử lại sau ${retrySecs}s`, "warn");
        quotaHit = true;
        startRetryTimer(retrySecs);
        return;
      }

      const isExhausted =
        errMessage.includes("503") ||
        errMessage.includes("UNAVAILABLE") ||
        errMessage.includes("high demand") ||
        errMessage.includes("quá tải") ||
        errMessage.includes("RESOURCE_EXHAUSTED") ||
        errMessage.includes("429") ||
        errMessage.includes("Quota exceeded") ||
        errMessage.includes("limit") ||
        errMessage.includes("exhausted");

      if (isExhausted) {
        const secMatch = errMessage.match(/Please retry in ([\d\.]+)s/i) || errMessage.match(/retry after ([\d\.]+)s/i);
        const suggestedSecs = secMatch ? Math.ceil(parseFloat(secMatch[1])) : 4;
        logApi("/api/translate", 503, `Máy chủ AI bận/tải cao - Đang chuẩn bị thử lại sau ${suggestedSecs}s`, "warn");
        quotaHit = true;
        startRetryTimer(suggestedSecs);
      } else {
        logApi("/api/translate", "NET_ERR", errMessage || "Translation failed", "error");
        setTranslateError(errMessage || "Đã xảy ra lỗi dịch thuật. Hãy thử lại.");
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        if (!quotaHit) setTranslateLoading(false);
      }
    }
  }, [
    sourceText,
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
    setTranslatedText,
    translationExplanation,
    setTranslationExplanation,
    storyInsight,
    setStoryInsight,
    translateLoading,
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
