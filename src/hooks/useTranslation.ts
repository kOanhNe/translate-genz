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
import { requestStudioTranslation, TranslationApiError } from "../services/translationClient";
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
  const [detectedCharacters, setDetectedCharacters] = useState<CharacterName[]>([]);
  const [detectedHonorifics, setDetectedHonorifics] = useState<HonorificTerm[]>([]);
  const [detectedRelationships, setDetectedRelationships] = useState<CharacterRelationship[]>([]);
  const [detectedTerms, setDetectedTerms] = useState<StoryTerm[]>([]);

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

  const handleTranslate = useCallback(async () => {
    if (!sourceText.trim() || abortControllerRef.current) return;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setTranslateLoading(true);
    setSubtitleProgress("");
    setTranslateError("");
    setTranslatedText("");
    setTranslationModels({});
    setTranslationExplanation("");
    setStoryInsight("");
    try {
      const { data } = await requestStudioTranslation({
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
      }, controller.signal, (part, total, retry) => {
        if (retry) {
          const target = total > 1 ? `phần ${part}/${total}` : "yêu cầu";
          setSubtitleProgress(`Đang chờ ${retry.seconds} giây để thử lại ${target}…`);
          logApi("/api/translate", retry.status || "NET_ERR", retry.message, "warn");
        } else {
          setSubtitleProgress(total > 1 ? `Đang dịch phần ${part}/${total}…` : "");
        }
      });
      if (abortControllerRef.current !== controller || controller.signal.aborted) return;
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

      if (data.storyInsight) setStoryInsight(data.storyInsight);
      if (data.plotSummaryUpdate || data.storyInsight) {
        onStoryMemoryUpdate?.({
          plotSummaryUpdate: data.plotSummaryUpdate,
          storyInsight: data.storyInsight
        });
      }

      const detected = {
        detectedCharacters: Array.isArray(data.detectedCharacters) ? data.detectedCharacters : [],
        detectedHonorifics: Array.isArray(data.detectedHonorifics) ? data.detectedHonorifics : [],
        detectedRelationships: Array.isArray(data.detectedRelationships) ? data.detectedRelationships : [],
        detectedTerms: Array.isArray(data.detectedTerms) ? data.detectedTerms : [],
        recentCharacters: Array.isArray(data.recentCharacters) ? data.recentCharacters : []
      };
      setDetectedCharacters(detected.detectedCharacters);
      setDetectedHonorifics(detected.detectedHonorifics);
      setDetectedRelationships(detected.detectedRelationships);
      setDetectedTerms(detected.detectedTerms);
      onDetectedMemory?.(detected);
    } catch (error) {
      if (abortControllerRef.current !== controller || controller.signal.aborted) return;
      const message = error instanceof Error && error.message ? error.message : "Đã xảy ra lỗi dịch thuật. Hãy thử lại.";
      const status = error instanceof TranslationApiError || error instanceof ApiResponseFormatError ? error.status : 0;
      logApi("/api/translate", status || "NET_ERR", message, "error");
      setTranslateError(message);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setSubtitleProgress("");
        setTranslateLoading(false);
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
    logApi
  ]);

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
    resetTranslation
  };
}
