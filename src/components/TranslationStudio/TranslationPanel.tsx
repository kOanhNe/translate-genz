import React, { useState, useMemo } from "react";
import {
  ArrowLeftRight,
  Trash2,
  Volume2,
  BookOpen,
  Sparkles,
  Lightbulb,
  Copy,
  Check,
  AlertTriangle,
  RotateCcw,
  TrendingUp,
  Quote,
  GraduationCap,
  Brain,
  Users,
  ChevronDown,
  Settings,
  Square,
  Zap,
  Globe
} from "lucide-react";
import {
  StyleType,
  TrendIntensity,
  EmotionalIntensity,
  ContentSafetyMode,
  CharacterName,
  HonorificTerm,
  CharacterRelationship,
  Story
} from "../../types";
import {
  PRESET_LANGUAGES,
  STYLE_DEFINITIONS,
  TTS_EMOTION_TAGS,
  STORY_NARRATION_PRESETS,
  PRESET_PROMPTS_FOR_TRANSLATION,
  LESSON_2026_GUIDE,
  ZH_VI_NATURAL_TRANSLATION_GUIDE
} from "../../data";
import { CharacterMemory } from "../CharacterManager/CharacterMemory";
import { LiveTrendsNewsfeed } from "../LiveTrends/LiveTrendsNewsfeed";

export interface TranslationPanelProps {
  // Text & Languages
  sourceText: string;
  setSourceText: (text: string) => void;
  sourceLang: string;
  setSourceLang: (lang: string) => void;
  targetLang: string;
  setTargetLang: (lang: string) => void;
  translationStyle: StyleType;
  setTranslationStyle: (style: StyleType) => void;

  // Translation Output & Status
  translatedText: string;
  setTranslatedText: (text: string) => void;
  translationExplanation: string;
  setTranslationExplanation: (exp: string) => void;
  storyInsight?: string;
  setStoryInsight?: (insight: string) => void;
  translateLoading: boolean;
  translateError: string;
  setTranslateError: (err: string) => void;
  isQuotaExhausted: boolean;
  retryCountdown: number;
  maxRetryCountdown: number;
  onTranslate: () => void;
  onStopTranslate?: () => void;
  onImmediateRetry: () => void;
  onSwapLanguages: () => void;

  // Advanced Tuning
  humanMode: boolean;
  setHumanMode: (mode: boolean) => void;
  trendIntensity: TrendIntensity;
  setTrendIntensity: (intensity: TrendIntensity) => void;
  emotionalIntensity: EmotionalIntensity;
  setEmotionalIntensity: (intensity: EmotionalIntensity) => void;
  contentSafetyMode: ContentSafetyMode;
  setContentSafetyMode: (mode: ContentSafetyMode) => void;
  enableTtsEmotionTags: boolean;
  setEnableTtsEmotionTags: (enabled: boolean) => void;
  enableStoryNarration: boolean;
  setEnableStoryNarration: (enabled: boolean) => void;
  bypassCensorship: boolean;
  setBypassCensorship: (bypass: boolean) => void;

  // Story & Character Memory integration
  stories: Story[];
  setStories: React.Dispatch<React.SetStateAction<Story[]>>;
  activeStoryId: string;
  setActiveStoryId: (id: string) => void;
  characterNames: CharacterName[];
  setCharacterNames: React.Dispatch<React.SetStateAction<CharacterName[]>>;
  novelGenre: "none" | "auto" | "modern" | "ancient" | "beast" | "abo" | "nien_dai";
  setNovelGenre: (genre: "none" | "auto" | "modern" | "ancient" | "beast" | "abo" | "nien_dai") => void;
  novelPronoun: string;
  setNovelPronoun: (pronoun: string) => void;
  customNovelPronoun: string;
  setCustomNovelPronoun: (pronoun: string) => void;
  detectedCharacters: CharacterName[];
  setDetectedCharacters: React.Dispatch<React.SetStateAction<CharacterName[]>>;
  honorificTerms?: HonorificTerm[];
  setHonorificTerms?: React.Dispatch<React.SetStateAction<HonorificTerm[]>>;
  characterRelationships?: CharacterRelationship[];
  setCharacterRelationships?: React.Dispatch<React.SetStateAction<CharacterRelationship[]>>;
  detectedHonorifics?: HonorificTerm[];
  setDetectedHonorifics?: React.Dispatch<React.SetStateAction<HonorificTerm[]>>;
  detectedRelationships?: CharacterRelationship[];
  setDetectedRelationships?: React.Dispatch<React.SetStateAction<CharacterRelationship[]>>;
  autoSaveDetectedCharacters: boolean;
  setAutoSaveDetectedCharacters: (autoSave: boolean) => void;

  // Refs & Modals
  sourceTextareaRef: React.RefObject<HTMLTextAreaElement | null>;
  characterOriginalInputRef?: React.RefObject<HTMLInputElement | null>;
  onOpenShortcutsModal: () => void;
  onAddApiLog: (endpoint: string, status: number | string, message: string, type: "success" | "warn" | "error") => void;
}

export const TranslationPanel: React.FC<TranslationPanelProps> = React.memo(({
  sourceText,
  setSourceText,
  sourceLang,
  setSourceLang,
  targetLang,
  setTargetLang,
  translationStyle,
  setTranslationStyle,
  translatedText,
  setTranslatedText,
  translationExplanation,
  setTranslationExplanation,
  storyInsight = "",
  translateLoading,
  translateError,
  setTranslateError,
  isQuotaExhausted,
  retryCountdown,
  maxRetryCountdown,
  onTranslate,
  onStopTranslate,
  onImmediateRetry,
  onSwapLanguages,
  humanMode,
  setHumanMode,
  trendIntensity,
  setTrendIntensity,
  emotionalIntensity,
  setEmotionalIntensity,
  contentSafetyMode,
  setContentSafetyMode,
  enableTtsEmotionTags,
  setEnableTtsEmotionTags,
  enableStoryNarration,
  setEnableStoryNarration,
  bypassCensorship,
  setBypassCensorship,
  stories,
  setStories,
  activeStoryId,
  setActiveStoryId,
  characterNames,
  setCharacterNames,
  novelGenre,
  setNovelGenre,
  novelPronoun,
  setNovelPronoun,
  customNovelPronoun,
  setCustomNovelPronoun,
  detectedCharacters,
  setDetectedCharacters,
  honorificTerms = [],
  setHonorificTerms,
  characterRelationships = [],
  setCharacterRelationships,
  detectedHonorifics = [],
  setDetectedHonorifics,
  detectedRelationships = [],
  setDetectedRelationships,
  autoSaveDetectedCharacters,
  setAutoSaveDetectedCharacters,
  sourceTextareaRef,
  characterOriginalInputRef,
  onOpenShortcutsModal,
  onAddApiLog
}) => {
  const [translateCopied, setTranslateCopied] = useState(false);
  const [lessonCopied, setLessonCopied] = useState(false);
  const [loadingSeconds, setLoadingSeconds] = useState(0);

  // ✅ Item 18: Main tabs to separate CharacterMemory and Live Trends
  const [activeMainTab, setActiveMainTab] = useState<"translate" | "memory" | "trends">("translate");

  // ✅ Item 19: Tab between Analysis and Wisdom on the right panel
  const [rightPanelTab, setRightPanelTab] = useState<"analysis" | "wisdom">("analysis");

  // Tab for Cẩm nang dịch thuật & bắt trend
  const [guideTab, setGuideTab] = useState<"trend" | "zh_vi">("zh_vi");

  React.useEffect(() => {
    let interval: NodeJS.Timeout;
    if (translateLoading) {
      setLoadingSeconds(0);
      interval = setInterval(() => {
        setLoadingSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      setLoadingSeconds(0);
    }
    return () => clearInterval(interval);
  }, [translateLoading]);

  const activeStory = useMemo(
    () => stories.find((s) => s.id === activeStoryId) || stories[0],
    [stories, activeStoryId]
  );

  // Badge count on "Nhân Vật & Truyện" tab
  const detectedCount = useMemo(
    () => detectedCharacters.length + detectedHonorifics.length + detectedRelationships.length,
    [detectedCharacters.length, detectedHonorifics.length, detectedRelationships.length]
  );

  const handleCopyText = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setTranslateCopied(true);
    setTimeout(() => setTranslateCopied(false), 2000);
  };

  const handleCopyLesson = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setLessonCopied(true);
    setTimeout(() => setLessonCopied(false), 2000);
    onAddApiLog("Bài Học Tác Phẩm", "COPY", "Đã sao chép bài học nhân sinh từ câu chuyện!", "success");
  };

  const handleInsertTtsTag = (tag: string) => {
    const textarea = sourceTextareaRef.current;
    if (textarea) {
      const start = textarea.selectionStart || 0;
      const end = textarea.selectionEnd || 0;
      const newText = sourceText.substring(0, start) + tag + " " + sourceText.substring(end);
      setSourceText(newText);
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + tag.length + 1, start + tag.length + 1);
      }, 0);
    } else {
      setSourceText(sourceText ? `${sourceText} ${tag}` : tag);
    }
  };

  const handleInsertNarrationSnippet = (snippet: string) => {
    const textarea = sourceTextareaRef.current;
    if (textarea) {
      const start = textarea.selectionStart || 0;
      const end = textarea.selectionEnd || 0;
      const newText = sourceText.substring(0, start) + snippet + sourceText.substring(end);
      setSourceText(newText);
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(start + snippet.length, start + snippet.length);
      }, 0);
    } else {
      setSourceText(sourceText ? `${sourceText}\n${snippet}` : snippet);
    }
  };

  return (
    <div className="bg-slate-950/60 backdrop-blur-md rounded-2xl border border-slate-800/80 overflow-hidden shadow-2xl">
      {/* Top Config Header */}
      <div className="p-4 bg-slate-900/50 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 flex-wrap">
          <select
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
            className="bg-slate-800/80 border border-slate-700/60 rounded-xl px-4 py-2 text-sm text-slate-100 hover:border-slate-600 transition-colors focus:ring-2 focus:ring-purple-500 outline-none cursor-pointer"
          >
            {PRESET_LANGUAGES.map((lang) => (
              <option key={`src-${lang.code}`} value={lang.code}>
                {lang.flag} {lang.name}
              </option>
            ))}
          </select>

          <button
            onClick={onSwapLanguages}
            className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700/60 text-slate-300 hover:text-white hover:border-slate-500 hover:bg-slate-700/40 transition-all cursor-pointer"
            title="Đảo chiều ngôn ngữ dịch (Alt + S)"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="bg-slate-800/80 border border-slate-700/60 rounded-xl px-4 py-2 text-sm text-slate-100 hover:border-slate-600 transition-colors focus:ring-2 focus:ring-purple-500 outline-none cursor-pointer"
          >
            {PRESET_LANGUAGES.filter((lang) => lang.code !== "auto").map((lang) => (
              <option key={`tar-${lang.code}`} value={lang.code}>
                {lang.flag} {lang.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-500 animate-pulse" />
          <span className="text-xs font-semibold text-slate-300">Văn phong: </span>
          <span className="text-xs font-bold text-slate-100 bg-purple-900/30 border border-purple-800/50 px-2 py-0.5 rounded uppercase tracking-wide">
            {STYLE_DEFINITIONS.find((s) => s.id === translationStyle)?.name}
          </span>
        </div>
      </div>

      {/* ✅ MAIN TAB BAR (Item 18) */}
      <div className="border-b border-slate-800/80 bg-slate-900/30 px-4">
        <div className="flex items-center gap-1 -mb-px">
          <button
            type="button"
            onClick={() => setActiveMainTab("translate")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
              activeMainTab === "translate"
                ? "border-purple-500 text-purple-300"
                : "border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700"
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Dịch Thuật</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMainTab("memory")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
              activeMainTab === "memory"
                ? "border-emerald-500 text-emerald-300"
                : "border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Nhân Vật & Truyện</span>
            <span className="text-[10px] bg-slate-800 text-slate-300 border border-slate-700 px-1.5 py-0.5 rounded-full font-mono">
              {characterNames.length + honorificTerms.length}
            </span>
            {detectedCount > 0 && (
              <span className="text-[10px] bg-amber-500 text-slate-950 font-black px-1.5 py-0.5 rounded-full animate-pulse">
                +{detectedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveMainTab("trends")}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-bold border-b-2 transition-all cursor-pointer ${
              activeMainTab === "trends"
                ? "border-pink-500 text-pink-300"
                : "border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700"
            }`}
          >
            <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
            <span>Trend Nhập Khẩu</span>
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pink-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-pink-500"></span>
            </span>
            <span className="text-[10px] bg-pink-950/80 text-pink-300 border border-pink-800/60 px-1.5 py-0.5 rounded font-mono font-bold">
              24h Live
            </span>
          </button>
        </div>
      </div>

      {/* ═══════════ TAB: TRANSLATE ═══════════ */}
      <div className={activeMainTab === "translate" ? "" : "hidden"}>
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800/80">
          {/* ═══ LEFT: INPUT ═══ */}
          <div className="lg:col-span-6 p-6 space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              {/* Source textarea */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Văn bản gốc
                  </label>
                  <button
                    type="button"
                    onClick={() => setActiveMainTab("trends")}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-pink-400 hover:text-pink-300 bg-pink-950/40 hover:bg-pink-950/70 border border-pink-900/50 px-2 py-0.5 rounded-full transition-all cursor-pointer"
                    title="Mở Bảng Tin Trend Nhập Khẩu cập nhật 24h qua Google Search"
                  >
                    <Zap className="w-3 h-3 text-amber-400 fill-amber-400" />
                    <span>Trend Nhập Khẩu 24h</span>
                  </button>
                </div>
                <button
                  onClick={() => setSourceText("")}
                  className="text-slate-400 hover:text-red-400 transition-colors p-1 rounded hover:bg-slate-800 text-xs flex items-center gap-1 cursor-pointer"
                  title="Xóa nội dung (Alt + E)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa sạch</span>
                </button>
              </div>
              <textarea
                ref={sourceTextareaRef}
                rows={10}
                placeholder="Nhập hoặc dán văn bản dịch của bạn ở đây... (ví dụ: '陆沉看着她，眼中闪过一丝复杂' hoặc một đoạn văn bất kỳ)"
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                className="w-full bg-slate-900/30 border border-slate-800/80 focus:border-purple-500/80 rounded-xl p-4 text-slate-100 placeholder:text-slate-500 leading-relaxed outline-none focus:ring-2 focus:ring-purple-500/25 transition-all text-sm resize-none"
              />

              {/* ✅ Item 20: STYLE CHIPS HORIZONTAL (thay cho 6 thẻ dọc) */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  🎨 Văn Phong Dịch Thuật
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {STYLE_DEFINITIONS.map((style) => {
                    const isSelected = translationStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        onClick={() => setTranslationStyle(style.id as StyleType)}
                        title={`${style.name} — ${style.desc}`}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                          isSelected
                            ? "bg-purple-600 text-white border-purple-500 shadow-md shadow-purple-900/40"
                            : "bg-slate-900/50 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
                        }`}
                      >
                        {style.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ✅ Item 17: 3 khối TTS/Narration/Preset gộp vào 1 <details> */}
              <details className="group bg-slate-950/70 rounded-xl border border-slate-800/80 overflow-hidden">
                <summary className="cursor-pointer p-3 flex items-center justify-between text-xs font-bold text-slate-200 hover:bg-slate-900/50 transition-colors list-none [&::-webkit-details-marker]:hidden">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-purple-400" />
                    <span>Công cụ nâng cao</span>
                    <span className="text-[10px] text-slate-500 font-normal">
                      (TTS · Lời dẫn · Ví dụ mẫu)
                    </span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180" />
                </summary>
                <div className="p-3 border-t border-slate-800/60 space-y-3">
                  {/* TTS Emotion Tags */}
                  <div className="space-y-2 bg-slate-900/40 p-3 rounded-lg border border-slate-800/60">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 pb-2">
                      <div className="flex items-center gap-2">
                        <Volume2 className="w-4 h-4 text-purple-400" />
                        <span className="text-xs font-bold text-slate-200">
                          Tag Cảm Xúc AI TTS
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-medium text-slate-400">Tự động:</span>
                        <div className="inline-flex rounded-md p-0.5 bg-slate-950 border border-slate-800">
                          <button
                            type="button"
                            onClick={() => setEnableTtsEmotionTags(true)}
                            className={`px-2 py-0.5 text-[10px] font-bold rounded transition-all cursor-pointer ${
                              enableTtsEmotionTags
                                ? "bg-purple-600 text-white"
                                : "text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            BẬT ⚡
                          </button>
                          <button
                            type="button"
                            onClick={() => setEnableTtsEmotionTags(false)}
                            className={`px-2 py-0.5 text-[10px] font-bold rounded transition-all cursor-pointer ${
                              !enableTtsEmotionTags
                                ? "bg-rose-700 text-white"
                                : "text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            TẮT 🚫
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {TTS_EMOTION_TAGS.map((item) => (
                        <button
                          key={item.tag}
                          type="button"
                          onClick={() => handleInsertTtsTag(item.tag)}
                          title={`${item.tag}: ${item.desc}`}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer active:scale-95 ${item.border}`}
                        >
                          <span>{item.icon}</span>
                          <span className="font-mono text-[10px]">{item.tag}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Story Narration */}
                  <div className="space-y-2 bg-slate-900/40 p-3 rounded-lg border border-slate-800/60">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 pb-2">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-amber-400" />
                        <span className="text-xs font-bold text-slate-200">
                          Lời Dẫn Kể Chuyện (Intro / Outro)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-medium text-slate-400">Tự động:</span>
                        <div className="inline-flex rounded-md p-0.5 bg-slate-950 border border-slate-800">
                          <button
                            type="button"
                            onClick={() => setEnableStoryNarration(true)}
                            className={`px-2 py-0.5 text-[10px] font-bold rounded transition-all cursor-pointer ${
                              enableStoryNarration
                                ? "bg-amber-600 text-slate-950"
                                : "text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            BẬT ✨
                          </button>
                          <button
                            type="button"
                            onClick={() => setEnableStoryNarration(false)}
                            className={`px-2 py-0.5 text-[10px] font-bold rounded transition-all cursor-pointer ${
                              !enableStoryNarration
                                ? "bg-slate-700 text-white"
                                : "text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            TẮT 🚫
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {STORY_NARRATION_PRESETS.map((item, idx) => (
                        <button
                          key={`narr-${idx}`}
                          type="button"
                          onClick={() => handleInsertNarrationSnippet(item.text)}
                          title={item.label}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium border border-amber-800/40 bg-amber-950/20 text-amber-300 hover:bg-amber-900/40 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                        >
                          <span>{item.icon}</span>
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Preset examples */}
                  <div className="space-y-2 bg-slate-900/40 p-3 rounded-lg border border-slate-800/60">
                    <div className="flex items-center gap-2 pb-1">
                      <Lightbulb className="w-4 h-4 text-amber-500" />
                      <span className="text-xs font-bold text-slate-200">
                        Ví Dụ Mẫu Thử Nhanh
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_PROMPTS_FOR_TRANSLATION.map((preset, idx) => {
                        const styleLabel = STYLE_DEFINITIONS.find((s) => s.id === preset.style)?.name;
                        return (
                          <button
                            key={`preset-${idx}`}
                            onClick={() => {
                              setSourceLang(preset.source);
                              setTargetLang(preset.target);
                              setTranslationStyle(preset.style);
                              setSourceText(preset.text);
                            }}
                            className="text-xs bg-slate-800/50 hover:bg-slate-800 hover:text-slate-100 border border-slate-800 hover:border-slate-700 text-slate-400 px-2.5 py-1.5 rounded-lg transition-all text-left max-w-full truncate cursor-pointer"
                            title={preset.text}
                          >
                            <span className="font-bold text-purple-400">[{preset.label || styleLabel}]</span> {preset.text}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </details>

              {/* Cẩm Nang Dịch Thuật & Bắt Trend Collapsible Guide */}
              <details className="group bg-gradient-to-r from-purple-950/40 via-slate-950/70 to-indigo-950/40 rounded-xl border border-purple-800/50 overflow-hidden shadow-lg">
                <summary className="cursor-pointer p-3 flex items-center justify-between text-xs font-bold text-purple-200 hover:bg-purple-900/20 transition-colors list-none [&::-webkit-details-marker]:hidden">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-pink-400 animate-pulse" />
                    <span className="bg-gradient-to-r from-purple-200 via-pink-200 to-indigo-200 bg-clip-text text-transparent font-extrabold">
                      📖 Cẩm Nang: Bí Quyết Dịch Trung - Việt & Bắt Trend Tự Nhiên
                    </span>
                    <span className="text-[10px] bg-purple-500/25 border border-purple-500/40 text-purple-300 px-2 py-0.5 rounded-full font-mono font-semibold">
                      7 Bí Quyết + 10 Câu Luyện
                    </span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-purple-400 transition-transform group-open:rotate-180" />
                </summary>
                <div className="p-4 border-t border-purple-800/40 space-y-4 text-xs">
                  {/* Guide Mode Tabs */}
                  <div className="flex flex-wrap items-center gap-2 border-b border-purple-900/50 pb-2.5">
                    <button
                      type="button"
                      onClick={() => setGuideTab("zh_vi")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                        guideTab === "zh_vi"
                          ? "bg-purple-600 text-white shadow-md shadow-purple-900/40"
                          : "bg-slate-900/60 text-slate-400 hover:text-slate-200 border border-slate-800"
                      }`}
                    >
                      <GraduationCap className="w-3.5 h-3.5 text-pink-300" />
                      <span>7 Bí Quyết Dịch Trung - Việt & 10 Câu Thực Hành</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuideTab("trend")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                        guideTab === "trend"
                          ? "bg-purple-600 text-white shadow-md shadow-purple-900/40"
                          : "bg-slate-900/60 text-slate-400 hover:text-slate-200 border border-slate-800"
                      }`}
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-purple-300" />
                      <span>5 Quy Tắc Bắt Trend & Bảng Tra Cứu</span>
                    </button>
                  </div>

                  {guideTab === "zh_vi" ? (
                    <div className="space-y-4">
                      {/* Subtitle banner */}
                      <div className="bg-slate-900/60 p-3 rounded-lg border border-purple-900/30 space-y-1">
                        <p className="font-bold text-purple-300 text-xs flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-pink-400" />
                          {ZH_VI_NATURAL_TRANSLATION_GUIDE.title}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {ZH_VI_NATURAL_TRANSLATION_GUIDE.subtitle}
                        </p>
                      </div>

                      {/* 6-step workflow */}
                      <div className="space-y-2">
                        <p className="font-bold text-slate-200 text-xs flex items-center gap-1.5">
                          <Brain className="w-4 h-4 text-indigo-400" />
                          Quy Trình Dịch 6 Bước Chuẩn Xác:
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                          {ZH_VI_NATURAL_TRANSLATION_GUIDE.workflow.map((item) => (
                            <div
                              key={`wf-${item.step}`}
                              className="bg-slate-900/50 p-2 rounded-lg border border-slate-800/80 space-y-1 text-center"
                            >
                              <div className="w-5 h-5 mx-auto rounded-full bg-indigo-900/60 text-indigo-200 flex items-center justify-center text-[10px] font-bold">
                                {item.step}
                              </div>
                              <p className="font-bold text-indigo-300 text-[10px] leading-tight">{item.title}</p>
                              <p className="text-[9px] text-slate-400 leading-tight">{item.detail}</p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 7 Rules Cards */}
                      <div className="space-y-2">
                        <p className="font-bold text-slate-200 text-xs flex items-center gap-1.5">
                          <GraduationCap className="w-4 h-4 text-pink-400" />
                          7 Bí Quyết Tránh Dịch Cứng / Từ Đối Từ:
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {ZH_VI_NATURAL_TRANSLATION_GUIDE.rules.map((rule) => (
                            <div
                              key={`zhvi-rule-${rule.num}`}
                              className="bg-slate-900/50 p-3 rounded-lg border border-slate-800/80 space-y-2"
                            >
                              <div className="flex items-center gap-1.5 font-bold text-purple-300 text-[11px]">
                                <span className="w-4 h-4 rounded-full bg-pink-900/60 text-pink-200 flex items-center justify-center text-[10px]">
                                  {rule.num}
                                </span>
                                <span>{rule.title}</span>
                              </div>
                              <p className="text-[11px] text-slate-400 leading-relaxed pl-5.5">
                                {rule.desc}
                              </p>

                              {/* Rule-specific extras */}
                              {rule.examples && (
                                <div className="space-y-1 pl-5.5">
                                  {rule.examples.map((ex, exIdx) => (
                                    <div key={exIdx} className="text-[10px] bg-slate-950/60 p-1.5 rounded border border-slate-800/60">
                                      <span className="font-bold text-amber-300">{ex.term}</span>:{" "}
                                      <span className="text-rose-400 line-through mr-1">≠ {ex.literal}</span> →{" "}
                                      <span className="text-emerald-300 font-medium">✅ {ex.natural}</span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {rule.comparison && (
                                <div className="pl-5.5 text-[10px] bg-slate-950/60 p-2 rounded border border-slate-800/60 space-y-1">
                                  {"source" in rule.comparison && (
                                    <p className="text-amber-200/90 font-mono text-[10px]">Trung: {rule.comparison.source}</p>
                                  )}
                                  <p className="text-rose-400/90">❌ Dịch cứng: &ldquo;{rule.comparison.literal}&rdquo;</p>
                                  <p className="text-emerald-300 font-semibold">✅ Lưu loát: &ldquo;{rule.comparison.natural}&rdquo;</p>
                                </div>
                              )}

                              {rule.speechLevels && (
                                <div className="pl-5.5 flex flex-wrap gap-1">
                                  {rule.speechLevels.map((lvl, lIdx) => (
                                    <div key={lIdx} className="text-[9px] bg-slate-950/60 px-2 py-1 rounded border border-slate-800/60">
                                      <span className="font-bold text-purple-300">{lvl.context}:</span>{" "}
                                      <span className="text-slate-300 italic">{lvl.examples}</span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {rule.structures && (
                                <div className="pl-5.5 grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10px]">
                                  {rule.structures.map((st, sIdx) => (
                                    <div key={sIdx} className="bg-slate-950/60 p-1.5 rounded border border-slate-800/60">
                                      <span className="font-mono text-purple-300 font-bold">{st.pattern}</span>
                                      <div className="text-emerald-300 text-[9px]">→ {st.natural}</div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {rule.specialSlangs && (
                                <div className="pl-5.5 space-y-1 text-[10px]">
                                  {rule.specialSlangs.map((sl, slIdx) => (
                                    <div key={slIdx} className="bg-slate-950/60 p-1.5 rounded border border-slate-800/60">
                                      <span className="font-bold text-amber-300">{sl.term}</span>:{" "}
                                      <span className="text-emerald-300">✅ {sl.natural}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 10 Interactive Practice Sentences */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="font-bold text-slate-200 text-xs flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-emerald-400" />
                            10 Câu Thực Hành Song Ngữ Trung - Việt (Bấm Để Thử Ngay):
                          </p>
                          <span className="text-[10px] text-slate-400">
                            Tự động điền câu gốc tiếng Trung vào khung dịch
                          </span>
                        </div>
                        <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-800/80 bg-slate-950/60 scrollbar-thin">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-slate-900/80 sticky top-0 border-b border-slate-800 text-slate-300 font-semibold">
                              <tr>
                                <th className="p-2 w-10">#</th>
                                <th className="p-2">Câu gốc tiếng Trung</th>
                                <th className="p-2 hidden md:table-cell">Ghi chú kỹ thuật</th>
                                <th className="p-2">Bản dịch lưu loát kỳ vọng</th>
                                <th className="p-2 text-right">Thực hành</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/60 text-slate-300">
                              {ZH_VI_NATURAL_TRANSLATION_GUIDE.practiceList.map((item, idx) => (
                                <tr key={`zhvi-practice-${idx}`} className="hover:bg-purple-950/30 transition-colors">
                                  <td className="p-2 font-mono text-slate-500 text-[10px]">{idx + 1}</td>
                                  <td className="p-2 font-medium text-amber-300 font-sans">{item.source}</td>
                                  <td className="p-2 text-slate-400 hidden md:table-cell text-[10px] italic">{item.note}</td>
                                  <td className="p-2 text-emerald-300 font-medium">{item.expected}</td>
                                  <td className="p-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSourceLang("zh");
                                        setTargetLang("vi");
                                        setTranslationStyle("genz");
                                        setSourceText(item.source);
                                        sourceTextareaRef?.current?.focus();
                                      }}
                                      className="px-2.5 py-1 bg-gradient-to-r from-emerald-600/40 to-teal-600/40 hover:from-emerald-600 hover:to-teal-600 border border-emerald-500/40 text-emerald-200 hover:text-white rounded text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap shadow-sm"
                                    >
                                      Thử ngay ✨
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Lesson Goals */}
                      <div className="bg-slate-900/60 p-3 rounded-lg border border-purple-900/30">
                        <p className="font-bold text-purple-300 text-xs mb-1.5 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-pink-400" />
                          Mục Tiêu Bắt Trend Tự Nhiên:
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-slate-300">
                          <div>✅ Giữ nguyên nghĩa gốc, không thêm bớt, không đổi ý cốt lõi</div>
                          <div>✅ Nghe tự nhiên như người Việt đang nói, có duyên và có nhịp</div>
                          <div>✅ Phân biệt trend mới vs từ lâu năm → dùng hợp ngữ cảnh</div>
                          <div>✅ Không nhồi bừa, không gượng ép — trend chỉ làm điểm nhấn</div>
                        </div>
                      </div>

                      {/* 5 Golden Rules */}
                      <div className="space-y-2">
                        <p className="font-bold text-slate-200 text-xs flex items-center gap-1.5">
                          <GraduationCap className="w-4 h-4 text-indigo-400" />
                          5 Quy Tắc Dịch Đúng & Bắt Trend Tự Nhiên:
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {LESSON_2026_GUIDE.rules.map((rule) => (
                            <div
                              key={`rule-${rule.num}`}
                              className="bg-slate-900/50 p-2.5 rounded-lg border border-slate-800/80 space-y-1"
                            >
                              <div className="flex items-center gap-1.5 font-bold text-purple-300 text-[11px]">
                                <span className="w-4 h-4 rounded-full bg-purple-800/60 text-purple-200 flex items-center justify-center text-[10px]">
                                  {rule.num}
                                </span>
                                <span>{rule.title}</span>
                              </div>
                              <p className="text-[11px] text-slate-400 leading-relaxed pl-5.5">
                                {rule.desc}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Cheat Sheet Table with Click-to-Test */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="font-bold text-slate-200 text-xs flex items-center gap-1.5">
                            <TrendingUp className="w-4 h-4 text-pink-400" />
                            Bảng Chuyển Đổi Nghĩa Gốc ⇄ Khẩu Ngữ & Trend Chuẩn Xác:
                          </p>
                          <span className="text-[10px] text-slate-400">
                            Bấm &ldquo;Thử mẫu&rdquo; để điền câu luyện tập ngay
                          </span>
                        </div>
                        <div className="max-h-60 overflow-y-auto rounded-lg border border-slate-800/80 bg-slate-950/60 scrollbar-thin">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-slate-900/80 sticky top-0 border-b border-slate-800 text-slate-300 font-semibold">
                              <tr>
                                <th className="p-2">Nghĩa gốc bất biến</th>
                                <th className="p-2">Khẩu ngữ & Trend chuẩn xác</th>
                                <th className="p-2 hidden sm:table-cell">Ví dụ tự nhiên</th>
                                <th className="p-2 text-right">Hành động</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/60 text-slate-300">
                              {LESSON_2026_GUIDE.trendTable.map((row, idx) => (
                                <tr
                                  key={`trend-table-${idx}`}
                                  className="hover:bg-purple-950/30 transition-colors"
                                >
                                  <td className="p-2 font-medium text-slate-300">{row.original}</td>
                                  <td className="p-2">
                                    <span className="font-bold text-pink-400">{row.trend}</span>{" "}
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 ml-1">
                                      {row.badge}
                                    </span>
                                  </td>
                                  <td className="p-2 text-slate-400 hidden sm:table-cell italic">
                                    &ldquo;{row.example}&rdquo;
                                  </td>
                                  <td className="p-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSourceLang("auto");
                                        setTargetLang("vi");
                                        setTranslationStyle("genz");
                                        setSourceText(row.example);
                                      }}
                                      className="px-2 py-1 bg-purple-600/30 hover:bg-purple-600/60 border border-purple-500/40 text-purple-300 hover:text-white rounded text-[10px] font-bold transition-all cursor-pointer"
                                    >
                                      Thử mẫu
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </details>

              {/* Advanced Controls — collapsible details */}
              <details className="group bg-slate-950/70 rounded-xl border border-slate-800/80 overflow-hidden">
                <summary className="cursor-pointer p-3 flex items-center justify-between text-xs font-bold text-slate-200 hover:bg-slate-900/50 transition-colors list-none [&::-webkit-details-marker]:hidden">
                  <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 text-indigo-400" />
                    <span>Tinh chỉnh nâng cao</span>
                    <span className="text-[10px] text-slate-500 font-normal">
                      (Trend · Cảm xúc · An toàn)
                    </span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180" />
                </summary>
                <div className="p-3 border-t border-slate-800/60 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* Trend */}
                  <div className="space-y-1.5 bg-slate-900/40 p-2.5 rounded-lg border border-slate-800/60">
                    <label className="text-[11px] font-semibold text-slate-300 block">
                      🔥 Độ Bắt Trend / Meme:
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { id: "off", label: "Tắt" },
                        { id: "bold", label: "Đậm" }
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setTrendIntensity(item.id as TrendIntensity)}
                          className={`py-1 text-[10px] font-bold rounded transition-all cursor-pointer ${
                            trendIntensity === item.id
                              ? "bg-purple-600 text-white"
                              : "bg-slate-950/50 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Emotion */}
                  <div className="space-y-1.5 bg-slate-900/40 p-2.5 rounded-lg border border-slate-800/60">
                    <label className="text-[11px] font-semibold text-slate-300 block">
                      🎭 Mức Độ Cảm Xúc:
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { id: "neutral", label: "Phẳng" },
                        { id: "dramatic", label: "Kịch" }
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setEmotionalIntensity(item.id as EmotionalIntensity)}
                          className={`py-1 text-[10px] font-bold rounded transition-all cursor-pointer ${
                            emotionalIntensity === item.id
                              ? "bg-pink-600 text-white"
                              : "bg-slate-950/50 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Human Mode */}
                  <div className="space-y-1.5 bg-slate-900/40 p-2.5 rounded-lg border border-slate-800/60">
                    <label className="text-[11px] font-semibold text-slate-300 block">
                      🗣️ Tăng Khẩu Ngữ / Cợt Nhả:
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => setHumanMode(true)}
                        className={`py-1 text-[10px] font-bold rounded transition-all cursor-pointer ${
                          humanMode
                            ? "bg-indigo-600 text-white"
                            : "bg-slate-950/50 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Tự nhiên hơn ✨
                      </button>
                      <button
                        type="button"
                        onClick={() => setHumanMode(false)}
                        className={`py-1 text-[10px] font-bold rounded transition-all cursor-pointer ${
                          !humanMode
                            ? "bg-slate-700 text-white"
                            : "bg-slate-950/50 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Tiết chế 🎯
                      </button>
                    </div>
                  </div>

                  {/* Safety */}
                  <div className="space-y-1.5 bg-slate-900/40 p-2.5 rounded-lg border border-slate-800/60">
                    <label className="text-[11px] font-semibold text-slate-300 block">
                      🛡️ An Toàn:
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => setContentSafetyMode("faithful")}
                        className={`py-1 text-[10px] font-bold rounded transition-all cursor-pointer ${
                          contentSafetyMode === "faithful"
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-950/50 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Nguyên Tác 💥
                      </button>
                      <button
                        type="button"
                        onClick={() => setContentSafetyMode("advertiser_safe")}
                        className={`py-1 text-[10px] font-bold rounded transition-all cursor-pointer ${
                          contentSafetyMode === "advertiser_safe"
                            ? "bg-amber-600 text-white"
                            : "bg-slate-950/50 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Quảng Cáo 🌿
                      </button>
                    </div>
                  </div>

                  {/* Bypass Censorship */}
                  <div className="space-y-1.5 bg-slate-900/40 p-2.5 rounded-lg border border-slate-800/60 md:col-span-2">
                    <label className="text-[11px] font-semibold text-slate-300 block">
                      ⚡ Lách Kiểm Duyệt Mạng Xã Hội:
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => setBypassCensorship(true)}
                        className={`py-1.5 text-[10px] font-bold rounded transition-all cursor-pointer ${
                          bypassCensorship
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-950/50 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        🛡️ Tự Động Lách
                      </button>
                      <button
                        type="button"
                        onClick={() => setBypassCensorship(false)}
                        className={`py-1.5 text-[10px] font-bold rounded transition-all cursor-pointer ${
                          !bypassCensorship
                            ? "bg-slate-700 text-white"
                            : "bg-slate-950/50 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        🚫 Chính Tả Chuẩn
                      </button>
                    </div>
                  </div>
                </div>
              </details>
            </div>

            {/* Translate / Stop button actions */}
            <div className="pt-2" id="translation-actions-container">
              {translateLoading ? (
                <div className="flex flex-col sm:flex-row items-stretch gap-2.5 animate-fadeIn">
                  <div className="flex-1 py-2.5 px-4 rounded-xl bg-purple-950/60 border border-purple-500/40 text-purple-200 text-xs font-semibold flex items-center justify-center sm:justify-start gap-3 shadow-inner">
                    <div className="w-4 h-4 border-2 border-purple-400/40 border-t-purple-300 rounded-full animate-spin shrink-0" />
                    <div className="flex flex-col text-left">
                      <span className="font-bold text-white text-xs flex items-center gap-1.5">
                        <span>Đang dịch Gemini AI...</span>
                        <span className="font-mono text-purple-300 bg-purple-900/80 px-1.5 py-0.5 rounded text-[11px] font-bold border border-purple-700/50">
                          {loadingSeconds}s
                        </span>
                      </span>
                      <span className="text-[10px] text-purple-300/80">
                        {sourceText.length > 5000 ? "Đang xử lý phân đoạn văn bản dài" : "Đang xử lý ngữ cảnh & văn phong"}
                      </span>
                    </div>
                  </div>
                  {onStopTranslate && (
                    <button
                      type="button"
                      onClick={onStopTranslate}
                      className="py-3 px-5 rounded-xl bg-gradient-to-r from-rose-600 via-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 active:scale-95 text-white font-extrabold text-xs tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg shadow-rose-950/50 border border-rose-400/30"
                      title="Dừng ngay tiến trình dịch thuật (Phím tắt: Esc)"
                      id="btn-stop-translation"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Dừng Dịch (Esc)</span>
                    </button>
                  )}
                </div>
              ) : (
                <button
                  onClick={onTranslate}
                  disabled={!sourceText.trim()}
                  className={`w-full py-3 px-4 rounded-xl font-bold text-xs tracking-wide flex flex-col items-center justify-center gap-1 cursor-pointer transition-all duration-300 ${
                    !sourceText.trim()
                      ? "bg-slate-800/40 text-slate-500 border-slate-800/80 cursor-not-allowed"
                      : "bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 text-white hover:opacity-95 shadow-md shadow-purple-950/40 hover:shadow-purple-500/20 active:scale-[0.99]"
                  }`}
                  title="Dịch bằng Gemini AI (Ctrl + Enter)"
                  id="btn-start-translation"
                >
                  <span className="flex items-center gap-1.5 font-extrabold uppercase tracking-wide text-sm">
                    <Sparkles className="w-4 h-4 text-purple-200 animate-pulse" />
                    Bắt Đầu Dịch Cao Cấp (Gemini AI)
                  </span>
                  <span className="text-[10px] text-purple-200/80 font-medium font-sans">
                    Biên dịch mượt tự động theo bối cảnh truyện và từ lóng (Ctrl + Enter)
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* ═══ RIGHT: OUTPUT ═══ */}
          <div className="lg:col-span-6 p-6 space-y-4 bg-slate-900/10 flex flex-col">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Kết quả dịch song ngữ
              </label>
              {translatedText && !isQuotaExhausted && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopyText(translatedText)}
                    className="text-slate-400 hover:text-white transition-colors p-1 rounded hover:bg-slate-800 text-xs flex items-center gap-1 cursor-pointer"
                  >
                    {translateCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Đã sao chép!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Sao chép (Alt + C)</span>
                      </>
                    )}
                  </button>
                  <span className="text-slate-800">|</span>
                  <button
                    onClick={() => {
                      setTranslatedText("");
                      setTranslationExplanation("");
                      setTranslateError("");
                    }}
                    className="text-slate-400 hover:text-rose-400 transition-colors p-1 rounded hover:bg-slate-800 text-xs flex items-center gap-1 cursor-pointer"
                    title="Xóa bản dịch"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa</span>
                  </button>
                </div>
              )}
            </div>

            {translateError && !isQuotaExhausted && (
              <div className="p-4 rounded-xl bg-red-950/40 border border-red-900/50 text-red-300 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-red-200">Lỗi Dịch Thuật</p>
                    <button
                      type="button"
                      onClick={onImmediateRetry}
                      className="px-2.5 py-1 rounded-lg bg-red-800/80 hover:bg-red-700 text-white font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Thử lại ngay</span>
                    </button>
                  </div>
                  <p className="mt-1 leading-relaxed">{translateError}</p>
                </div>
              </div>
            )}

            <div className="relative">
              {translateLoading && !isQuotaExhausted && (
                <div className="absolute inset-0 bg-slate-950/20 backdrop-blur-[1px] flex items-center justify-center rounded-xl" />
              )}
              <div
                className={`w-full bg-slate-950 border border-slate-800 rounded-xl p-5 min-h-[220px] text-slate-100 placeholder:text-slate-600 leading-relaxed text-sm overflow-y-auto ${
                  !translatedText && !translateLoading && !isQuotaExhausted
                    ? "flex items-center justify-center text-slate-500 italic"
                    : ""
                }`}
              >
                {isQuotaExhausted ? (
                  <div className="flex flex-col items-center justify-center text-center py-6 space-y-4 w-full">
                    <div className="relative">
                      <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
                        <AlertTriangle className="w-6 h-6 text-amber-500 animate-pulse" />
                      </div>
                      <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-amber-500 text-[9px] text-slate-950 font-extrabold items-center justify-center">
                          !
                        </span>
                      </span>
                    </div>
                    <div>
                      <p className="font-extrabold text-amber-400 text-sm">
                        Server busy - waiting to retry ({retryCountdown}s)
                      </p>
                      <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                        Hệ thống AI đang tạm thời bận hoặc chạm giới hạn quota. Trình dịch tự động xếp hàng và thử lại sau ít giây...
                      </p>
                    </div>
                    <div className="w-40 bg-slate-800 rounded-full h-1 overflow-hidden mx-auto">
                      <div
                        className="bg-amber-500 h-1 rounded-full transition-all duration-1000 ease-linear"
                        style={{
                          width: `${maxRetryCountdown > 0 ? (retryCountdown / maxRetryCountdown) * 100 : 100}%`
                        }}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onImmediateRetry}
                        className="px-3 py-1.5 rounded-lg bg-amber-600/80 hover:bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Thử lại ngay</span>
                      </button>
                      {onStopTranslate && (
                        <button
                          type="button"
                          onClick={onStopTranslate}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/80 hover:text-rose-300 border border-slate-700 hover:border-rose-700/60 text-slate-300 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                          title="Hủy chờ và dừng tiến trình (Esc)"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          <span>Hủy chờ</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : translatedText ? (
                  <p className="whitespace-pre-wrap font-sans text-slate-100 text-base">
                    {translatedText}
                  </p>
                ) : translateLoading ? (
                  <div className="space-y-4 w-full py-2">
                    <div className="flex items-center justify-between text-xs text-purple-300 font-mono">
                      <span className="flex items-center gap-1.5 font-sans font-medium">
                        <div className="w-3.5 h-3.5 border-2 border-purple-400 border-t-transparent rounded-full animate-spin shrink-0" />
                        {sourceText.length > 8000
                          ? `Đang phân đoạn và dịch văn bản dài (~${Math.round(sourceText.length / 1000)}k ký tự)...`
                          : "Đang dịch thuật và tối ưu văn phong AI..."}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold bg-purple-950/80 px-2 py-0.5 rounded border border-purple-800/60 shrink-0">
                          {loadingSeconds}s
                        </span>
                        {onStopTranslate && (
                          <button
                            type="button"
                            onClick={onStopTranslate}
                            className="px-2.5 py-0.5 bg-rose-600 hover:bg-rose-500 text-white rounded text-[11px] font-sans font-bold flex items-center gap-1 transition-all cursor-pointer shadow-sm active:scale-95"
                            title="Dừng tiến trình dịch thuật (Esc)"
                          >
                            <Square className="w-2.5 h-2.5 fill-current" />
                            <span>Dừng</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-purple-500 to-indigo-500 h-1.5 rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(96, Math.max(12, loadingSeconds * (sourceText.length > 8000 ? 2.5 : 12)))}%`
                        }}
                      />
                    </div>
                    <div className="space-y-2 w-full animate-pulse pt-1">
                      <div className="h-4 bg-slate-800/70 rounded w-11/12" />
                      <div className="h-4 bg-slate-800/70 rounded w-10/12" />
                      <div className="h-4 bg-slate-800/70 rounded w-8/12" />
                    </div>
                  </div>
                ) : (
                  "Bản dịch văn phong mới nhất sẽ hiển thị chi tiết tại đây..."
                )}
              </div>
            </div>

            {/* ✅ Item 19: Tabbed Panel — Phân Tích | Bài Học */}
            <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl overflow-hidden flex-1">
              <div className="flex border-b border-slate-800 bg-slate-950/40">
                <button
                  type="button"
                  onClick={() => setRightPanelTab("analysis")}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                    rightPanelTab === "analysis"
                      ? "border-purple-500 text-purple-300 bg-purple-500/5"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Phân Tích AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightPanelTab("wisdom")}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                    rightPanelTab === "wisdom"
                      ? "border-amber-500 text-amber-300 bg-amber-500/5"
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Bài Học</span>
                  {(storyInsight || activeStory?.lastLesson) && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  )}
                </button>
              </div>

              <div className="p-4 text-xs leading-relaxed">
                {/* TAB: ANALYSIS */}
                {rightPanelTab === "analysis" && (
                  <div className="space-y-2 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
                        Phân Tích Của Gemini AI & Văn Hoá Việt
                      </span>
                    </div>
                    {translationExplanation ? (
                      <p className="bg-slate-950/40 border-l-2 border-purple-500 p-3 rounded-r-lg whitespace-pre-line text-slate-300">
                        {translationExplanation}
                      </p>
                    ) : translateLoading ? (
                      <div className="space-y-2 animate-pulse">
                        <div className="h-3 bg-slate-800 rounded w-1/2" />
                        <div className="h-3 bg-slate-800 rounded w-full" />
                      </div>
                    ) : (
                      <p className="text-slate-500 italic p-2">
                        Giải thích lý do dùng từ lóng, cấu trúc email công sở, hoặc chiến lược dịch thuật sẽ hiển thị tại đây sau khi bạn dịch.
                      </p>
                    )}
                  </div>
                )}

                {/* TAB: WISDOM */}
                {rightPanelTab === "wisdom" && (
                  <div className="space-y-3 animate-fadeIn">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <GraduationCap className="w-3.5 h-3.5 text-amber-400" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                          Đúc Kết & Bài Học Từ Tác Phẩm
                        </span>
                      </div>
                      {(storyInsight || activeStory?.lastLesson) && (
                        <button
                          type="button"
                          onClick={() => handleCopyLesson(storyInsight || activeStory?.lastLesson || "")}
                          className="px-2 py-1 rounded bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-amber-300 text-[10px] font-semibold transition-all flex items-center gap-1 cursor-pointer"
                          title="Sao chép bài học nhân sinh này"
                        >
                          {lessonCopied ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">Đã chép!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-amber-400" />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {storyInsight || activeStory?.lastLesson ? (
                      <div className="relative pl-7 pr-3.5 py-3 bg-slate-950/70 rounded-lg border border-purple-900/60">
                        <Quote className="w-4 h-4 text-purple-400/70 absolute top-3 left-2.5 rotate-180" />
                        <p className="text-amber-100 font-medium italic text-xs leading-relaxed">
                          "{storyInsight || activeStory?.lastLesson}"
                        </p>
                        <div className="mt-2.5 pt-2 border-t border-slate-800/60 flex items-center justify-between flex-wrap gap-2 text-[10px] text-slate-400">
                          <span className="flex items-center gap-1.5 text-purple-300 font-medium">
                            <Brain className="w-3 h-3 text-purple-400 shrink-0" />
                            <span>Đã tự động lưu vào Bộ Nhớ Truyện</span>
                          </span>
                          <span className="font-mono text-emerald-400 font-bold bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-900/50">
                            {activeStory?.storyLessons?.length || 1} bài học
                          </span>
                        </div>
                      </div>
                    ) : translateLoading ? (
                      <div className="space-y-2 animate-pulse py-2">
                        <div className="h-3.5 bg-slate-800 rounded w-3/4" />
                        <div className="h-3 bg-slate-800 rounded w-full" />
                      </div>
                    ) : (
                      <div className="p-3 bg-slate-950/30 rounded-lg border border-dashed border-slate-800/80 text-slate-500 italic text-center text-[11px]">
                        💡 Sau khi dịch xong, AI sẽ tự động đúc kết bài học nhân sinh từ phân đoạn.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ═══════════ TAB: MEMORY (Item 18) ═══════════ */}
      {activeMainTab === "memory" && (
        <div className="p-6 animate-fadeIn">
          <CharacterMemory
            stories={stories}
            setStories={setStories}
            activeStoryId={activeStoryId}
            setActiveStoryId={setActiveStoryId}
            characterNames={characterNames}
            setCharacterNames={setCharacterNames}
            novelGenre={novelGenre}
            setNovelGenre={setNovelGenre}
            novelPronoun={novelPronoun}
            setNovelPronoun={setNovelPronoun}
            customNovelPronoun={customNovelPronoun}
            setCustomNovelPronoun={setCustomNovelPronoun}
            detectedCharacters={detectedCharacters}
            setDetectedCharacters={setDetectedCharacters}
            honorificTerms={honorificTerms}
            setHonorificTerms={setHonorificTerms}
            characterRelationships={characterRelationships}
            setCharacterRelationships={setCharacterRelationships}
            detectedHonorifics={detectedHonorifics}
            setDetectedHonorifics={setDetectedHonorifics}
            detectedRelationships={detectedRelationships}
            setDetectedRelationships={setDetectedRelationships}
            autoSaveDetectedCharacters={autoSaveDetectedCharacters}
            setAutoSaveDetectedCharacters={setAutoSaveDetectedCharacters}
            characterOriginalInputRef={characterOriginalInputRef}
            onAddApiLog={onAddApiLog}
          />
        </div>
      )}

      {/* ═══════════ TAB: LIVE TRENDS (Bảng Tin Trend Nhập Khẩu 24h) ═══════════ */}
      {activeMainTab === "trends" && (
        <div className="p-6 animate-fadeIn">
          <LiveTrendsNewsfeed
            onSelectTrendForTranslation={(sampleText, style) => {
              setSourceText(sampleText);
              if (style) setTranslationStyle(style);
              setActiveMainTab("translate");
            }}
            onAddApiLog={onAddApiLog}
          />
        </div>
      )}

      {/* Quick Shortcuts Bar */}
      <div className="p-3 bg-slate-950/80 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-[11px] text-slate-400">
        <div className="flex items-center gap-2">
          <span className="px-1.5 py-0.5 rounded bg-purple-500/10 border border-purple-500/35 text-purple-400 font-mono font-bold uppercase">
            Phím tắt Pro
          </span>
          <span>Sử dụng phím tắt để biên dịch siêu tốc:</span>
        </div>
        <div className="flex items-center gap-3.5 flex-wrap">
          <div className="flex items-center gap-1.5">
            <kbd className="font-mono bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded text-slate-200">Ctrl + Enter</kbd>
            <span>Dịch AI</span>
          </div>
          <div className="flex items-center gap-1.5">
            <kbd className="font-mono bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded text-slate-200">Alt + C</kbd>
            <span>Copy</span>
          </div>
          <div className="flex items-center gap-1.5">
            <kbd className="font-mono bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded text-slate-200">Alt + S</kbd>
            <span>Đảo chiều</span>
          </div>
          <div className="flex items-center gap-1.5">
            <kbd className="font-mono bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded text-slate-200">Alt + I</kbd>
            <span>Nhập liệu</span>
          </div>
          <div className="flex items-center gap-1.5">
            <kbd className="font-mono bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded text-slate-200">Alt + T</kbd>
            <span>Văn phong</span>
          </div>
          <button
            type="button"
            onClick={onOpenShortcutsModal}
            className="text-purple-400 hover:text-purple-300 transition-colors font-bold flex items-center gap-1 cursor-pointer"
          >
            Xem thêm phím tắt (Alt + K) ➔
          </button>
        </div>
      </div>
    </div>
  );
});

TranslationPanel.displayName = "TranslationPanel";