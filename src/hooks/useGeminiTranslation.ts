import { useState, useRef, useEffect, useCallback, Dispatch, SetStateAction } from "react";
import {
  StyleType,
  TrendIntensity,
  EmotionalIntensity,
  ContentSafetyMode,
  CharacterName,
  HonorificTerm,
  CharacterRelationship,
  mergeDetectedCharacters,
  mergeDetectedHonorifics,
  mergeDetectedRelationships,
  isKinshipOrHonorificTerm
} from "../types";

export interface UseGeminiTranslationParams {
  sourceText: string;
  sourceLang: string;
  targetLang: string;
  translationStyle: StyleType;
  novelGenre: "none" | "auto" | "modern" | "ancient" | "beast" | "abo" | "nien_dai";
  novelPronoun: string;
  customNovelPronoun: string;
  characterNames: CharacterName[];
  setCharacterNames?: Dispatch<SetStateAction<CharacterName[]>>;
  honorificTerms?: HonorificTerm[];
  setHonorificTerms?: Dispatch<SetStateAction<HonorificTerm[]>>;
  onHonorificTermsUpdate?: (terms: HonorificTerm[]) => void;
  characterRelationships?: CharacterRelationship[];
  setCharacterRelationships?: Dispatch<SetStateAction<CharacterRelationship[]>>;
  onRelationshipsUpdate?: (relationships: CharacterRelationship[]) => void;
  storySummary?: string;
  storyName?: string;
  onStoryMemoryUpdate?: (update: { plotSummaryUpdate?: string; storyInsight?: string }) => void;
  humanMode: boolean;
  trendIntensity: TrendIntensity;
  emotionalIntensity: EmotionalIntensity;
  contentSafetyMode: ContentSafetyMode;
  enableTtsEmotionTags: boolean;
  enableStoryNarration: boolean;
  bypassCensorship: boolean;
  autoSaveDetectedCharacters?: boolean;
  onAddApiLog?: (endpoint: string, status: number | string, message: string, type: "success" | "warn" | "error") => void;
}

export function useGeminiTranslation({
  sourceText,
  sourceLang,
  targetLang,
  translationStyle,
  novelGenre,
  novelPronoun,
  customNovelPronoun,
  characterNames,
  setCharacterNames,
  honorificTerms = [],
  setHonorificTerms,
  onHonorificTermsUpdate,
  characterRelationships = [],
  setCharacterRelationships,
  onRelationshipsUpdate,
  storySummary = "",
  storyName = "",
  onStoryMemoryUpdate,
  humanMode,
  trendIntensity,
  emotionalIntensity,
  contentSafetyMode,
  enableTtsEmotionTags,
  enableStoryNarration,
  bypassCensorship,
  autoSaveDetectedCharacters = true,
  onAddApiLog
}: UseGeminiTranslationParams) {
  const [translatedText, setTranslatedText] = useState("");
  const [translationExplanation, setTranslationExplanation] = useState("");
  const [storyInsight, setStoryInsight] = useState("");
  const [translateLoading, setTranslateLoading] = useState(false);
  const [translateError, setTranslateError] = useState("");
  const [isQuotaExhausted, setIsQuotaExhausted] = useState(false);
  const [retryCountdown, setRetryCountdown] = useState(0);
  const [maxRetryCountdown, setMaxRetryCountdown] = useState(5);
  const [detectedCharacters, setDetectedCharacters] = useState<CharacterName[]>([]);
  const [detectedHonorifics, setDetectedHonorifics] = useState<HonorificTerm[]>([]);
  const [detectedRelationships, setDetectedRelationships] = useState<CharacterRelationship[]>([]);

  const autoRetryAttemptedRef = useRef(false);
  const handleTranslateRef = useRef<() => void>(() => {});
  const abortControllerRef = useRef<AbortController | null>(null);
  const translateLoadingRef = useRef(false);
  translateLoadingRef.current = translateLoading;

  const logApi = useCallback(
    (endpoint: string, status: number | string, message: string, type: "success" | "warn" | "error") => {
      onAddApiLog?.(endpoint, status, message, type);
    },
    [onAddApiLog]
  );

  const handleStopTranslate = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setTranslateLoading(false);
    setIsQuotaExhausted(false);
    setRetryCountdown(0);
    logApi("/api/translate", "ABORT", "Đã dừng tiến trình dịch thuật theo yêu cầu của người dùng", "warn");
    setTranslateError("Đã dừng quá trình dịch thuật theo yêu cầu.");
  }, [logApi]);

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
    setMaxRetryCountdown(count);
  }, [logApi]);

  const handleTranslate = useCallback(async (options?: { forceRetry?: boolean }) => {
    if (options?.forceRetry) {
      autoRetryAttemptedRef.current = false;
    }
    if (!sourceText.trim()) return;

    if (translateLoadingRef.current && !options?.forceRetry) {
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sourceText,
          sourceLang,
          targetLang,
          style: translationStyle,
          novelGenre,
          novelPronoun: novelPronoun === "custom" ? customNovelPronoun : novelPronoun,
          characterNames,
          honorificTerms,
          characterRelationships,
          storySummary,
          storyName,
          humanMode,
          trendIntensity,
          emotionalIntensity,
          contentSafetyMode,
          enableTtsEmotionTags,
          enableStoryNarration,
          bypassCensorship
        })
      });

      const data = await response.json();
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
        logApi("/api/translate", 200, "Translated successfully", "success");
        setTranslatedText(data.translatedText);
        setTranslationExplanation(data.explanation);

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

        const batchDetectedChars: CharacterName[] = [];
        const batchHonorifics: HonorificTerm[] = [];
        const seenChars = new Set<string>();
        const seenHonors = new Set<string>();

        // Auto-save & save to detected characters list (strictly excluding honorific / kinship words)
        if (data.detectedCharacters && Array.isArray(data.detectedCharacters)) {
          data.detectedCharacters.forEach((det: CharacterName) => {
            if (det && det.original && det.original.trim()) {
              const orig = det.original.trim();
              const mapped = (det.mapped || "").trim();

              // Nếu là từ xưng hô, thân tộc hoặc danh xưng ngôi 3 -> tự động chuyển sang Bảng Danh Xưng
              if (isKinshipOrHonorificTerm(orig) || isKinshipOrHonorificTerm(mapped)) {
                const k = orig.toLowerCase();
                if (!seenHonors.has(k)) {
                  seenHonors.add(k);
                  batchHonorifics.push({
                    original: orig,
                    mapped: mapped || orig,
                    type: "kinship",
                    source: "auto"
                  });
                }
                return;
              }

              const k = orig.toLowerCase();
              if (!seenChars.has(k)) {
                seenChars.add(k);
                batchDetectedChars.push({
                  original: orig,
                  mapped: mapped || orig,
                  role: det.role ? det.role.trim() : "Chưa rõ",
                  source: "auto",
                  manuallyEdited: false
                });
              }
            }
          });
        }

        // Process dedicated detectedHonorifics from API
        if (data.detectedHonorifics && Array.isArray(data.detectedHonorifics)) {
          data.detectedHonorifics.forEach((h: HonorificTerm) => {
            if (h && h.original && h.original.trim()) {
              const orig = h.original.trim();
              const mapped = (h.mapped || orig).trim();
              const k = orig.toLowerCase();
              if (!seenHonors.has(k)) {
                seenHonors.add(k);
                batchHonorifics.push({
                  original: orig,
                  mapped: mapped,
                  type: h.type || "kinship",
                  source: "auto"
                });
              }
            }
          });
        }

        // Process dedicated detectedRelationships from API (Bảng quan hệ xưng hô đối thoại)
        const batchRelationships: CharacterRelationship[] = [];
        if (data.detectedRelationships && Array.isArray(data.detectedRelationships)) {
          data.detectedRelationships.forEach((r: any) => {
            if (r && r.personA && r.personB && r.aToB) {
              batchRelationships.push({
                id: `rel-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                personA: r.personA.trim(),
                personB: r.personB.trim(),
                aToB: r.aToB.trim(),
                bToA: r.bToA ? r.bToA.trim() : undefined,
                context: r.context ? r.context.trim() : "Hội thoại",
                source: "auto"
              });
            }
          });
        }

        setDetectedCharacters(batchDetectedChars);
        setDetectedHonorifics(batchHonorifics);
        setDetectedRelationships(batchRelationships);

        if (autoSaveDetectedCharacters && batchDetectedChars.length > 0 && setCharacterNames) {
          setCharacterNames(prev => mergeDetectedCharacters(prev, batchDetectedChars));
        }

        if (autoSaveDetectedCharacters && batchHonorifics.length > 0 && setHonorificTerms) {
          setHonorificTerms(prev => mergeDetectedHonorifics(prev, batchHonorifics));
        }

        if (batchHonorifics.length > 0) {
          onHonorificTermsUpdate?.(batchHonorifics);
        }

        if (autoSaveDetectedCharacters && batchRelationships.length > 0 && setCharacterRelationships) {
          setCharacterRelationships(prev => mergeDetectedRelationships(prev, batchRelationships));
        }

        if (batchRelationships.length > 0) {
          onRelationshipsUpdate?.(batchRelationships);
        }
      } else {
        logApi("/api/translate", "FAIL", "Unknown response structure", "error");
        throw new Error("Không thể thực hiện bản dịch.");
      }
    } catch (err: any) {
      if (err?.name === "AbortError" || controller.signal.aborted) {
        logApi("/api/translate", "ABORT", "Đã dừng tiến trình dịch thuật theo yêu cầu", "warn");
        setTranslateError("Đã dừng quá trình dịch thuật.");
        setTranslateLoading(false);
        return;
      }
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
      }
      if (!quotaHit) {
        setTranslateLoading(false);
      }
    }
  }, [
    sourceText,
    sourceLang,
    targetLang,
    translationStyle,
    novelGenre,
    novelPronoun,
    customNovelPronoun,
    characterNames,
    setCharacterNames,
    honorificTerms,
    setHonorificTerms,
    onHonorificTermsUpdate,
    characterRelationships,
    setCharacterRelationships,
    onRelationshipsUpdate,
    storySummary,
    storyName,
    onStoryMemoryUpdate,
    humanMode,
    trendIntensity,
    emotionalIntensity,
    contentSafetyMode,
    enableTtsEmotionTags,
    enableStoryNarration,
    bypassCensorship,
    autoSaveDetectedCharacters,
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
    setTranslateLoading,
    translateError,
    setTranslateError,
    isQuotaExhausted,
    retryCountdown,
    maxRetryCountdown,
    detectedCharacters,
    setDetectedCharacters,
    detectedHonorifics,
    setDetectedHonorifics,
    detectedRelationships,
    setDetectedRelationships,
    handleTranslate,
    handleStopTranslate,
    handleImmediateRetry
  };
}