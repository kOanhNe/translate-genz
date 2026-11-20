import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Flame, HelpCircle, X } from "lucide-react";
import {
  StyleType,
  TrendIntensity,
  EmotionalIntensity,
  ContentSafetyMode,
  CharacterName,
  HonorificTerm,
  CharacterRelationship,
  Story,
  ApiLog
} from "./types";
import { STYLE_DEFINITIONS } from "./data";
import { Header } from "./components/Header";
import { TranslationPanel } from "./components/TranslationStudio/TranslationPanel";
import { ApiMonitor } from "./components/ApiMonitor";
import { useGeminiTranslation } from "./hooks/useGeminiTranslation";
import { useTranslationShortcuts } from "./hooks/useTranslationShortcuts";
import {
  loadStoriesFromStorage,
  saveStoriesToStorage,
  loadActiveStoryIdFromStorage,
  saveActiveStoryIdToStorage,
  DEFAULT_STORIES
} from "./services/storage";

export default function App() {
  // --- Translation Basic State ---
  const [sourceText, setSourceText] = useState("");
  const [sourceLang, setSourceLang] = useState("zh");
  const [targetLang, setTargetLang] = useState("vi");
  const [translationStyle, setTranslationStyle] = useState<StyleType>("genz");
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  const sourceTextareaRef = useRef<HTMLTextAreaElement>(null);
  const characterOriginalInputRef = useRef<HTMLInputElement>(null);

  // --- Real-time API Monitor State ---
  const [apiLogs, setApiLogs] = useState<ApiLog[]>([]);
  const [apiMonitorStatus, setApiMonitorStatus] = useState<"stable" | "busy" | "rate_limited">("stable");

  const addApiLog = useCallback(
    (endpoint: string, status: number | string, message: string, type: "success" | "warn" | "error") => {
      const newLog: ApiLog = {
        id: Date.now().toString() + "-" + Math.random().toString(36).substring(2, 7),
        timestamp: new Date().toLocaleTimeString(),
        endpoint,
        status,
        message,
        type
      };
      setApiLogs((prev) => [newLog, ...prev].slice(0, 15));
      if (status === 429 || String(message).includes("RESOURCE_EXHAUSTED")) {
        setApiMonitorStatus("rate_limited");
      } else if (type === "error") {
        setApiMonitorStatus("busy");
      } else {
        setApiMonitorStatus("stable");
      }
    },
    []
  );

  // --- Advanced Translation Controls ---
  const [humanMode, setHumanMode] = useState<boolean>(true);
  const [trendIntensity, setTrendIntensity] = useState<TrendIntensity>(() => {
    try {
      const saved = localStorage.getItem("trendIntensity");
      if (saved === "off" || saved === "bold") {
        return saved;
      }
      return "bold";
    } catch {
      return "bold";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("trendIntensity", trendIntensity);
    } catch (e) {
      console.warn("Could not persist trendIntensity to localStorage", e);
    }
  }, [trendIntensity]);

  const [emotionalIntensity, setEmotionalIntensity] = useState<EmotionalIntensity>(() => {
    try {
      const saved = localStorage.getItem("emotionalIntensity");
      if (saved === "neutral" || saved === "dramatic") {
        return saved;
      }
      return "dramatic";
    } catch {
      return "dramatic";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("emotionalIntensity", emotionalIntensity);
    } catch (e) {
      console.warn("Could not persist emotionalIntensity to localStorage", e);
    }
  }, [emotionalIntensity]);

  const [contentSafetyMode, setContentSafetyMode] = useState<ContentSafetyMode>("faithful");

  const [enableTtsEmotionTags, setEnableTtsEmotionTags] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("enableTtsEmotionTags");
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("enableTtsEmotionTags", JSON.stringify(enableTtsEmotionTags));
    } catch (e) {
      console.warn("Could not persist enableTtsEmotionTags to localStorage", e);
    }
  }, [enableTtsEmotionTags]);

  const [enableStoryNarration, setEnableStoryNarration] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("enableStoryNarration");
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("enableStoryNarration", JSON.stringify(enableStoryNarration));
    } catch (e) {
      console.warn("Could not persist enableStoryNarration to localStorage", e);
    }
  }, [enableStoryNarration]);

  const [bypassCensorship, setBypassCensorship] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("bypassCensorship");
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("bypassCensorship", JSON.stringify(bypassCensorship));
    } catch (e) {
      console.warn("Could not persist bypassCensorship to localStorage", e);
    }
  }, [bypassCensorship]);

  // --- Stories & Character Memory (IndexedDB via localforage) ---
  const [stories, setStories] = useState<Story[]>(DEFAULT_STORIES);
  const [activeStoryId, setActiveStoryId] = useState<string>("story-1");
  const [isStorageLoaded, setIsStorageLoaded] = useState(false);

  const [novelGenre, setNovelGenre] = useState<"none" | "auto" | "modern" | "ancient" | "beast" | "abo" | "nien_dai">("auto");
  const [novelPronoun, setNovelPronoun] = useState<string>("auto");
  const [customNovelPronoun, setCustomNovelPronoun] = useState<string>("");
  const [characterNames, setCharacterNames] = useState<CharacterName[]>([]);
  const [honorificTerms, setHonorificTerms] = useState<HonorificTerm[]>([]);
  const [characterRelationships, setCharacterRelationships] = useState<CharacterRelationship[]>([]);
  const [autoSaveDetectedCharacters, setAutoSaveDetectedCharacters] = useState<boolean>(true);

  const lastLoadedStoryIdRef = useRef<string>("");
  const storiesRef = useRef<Story[]>(stories);
  storiesRef.current = stories;

  // Initial load from IndexedDB / localforage
  useEffect(() => {
    let isMounted = true;
    Promise.all([loadStoriesFromStorage(), loadActiveStoryIdFromStorage()])
      .then(([loadedStories, loadedActiveId]) => {
        if (!isMounted) return;
        setStories(loadedStories);
        const resolvedActiveId =
          loadedStories.some((s) => s.id === loadedActiveId)
            ? loadedActiveId
            : loadedStories[0]?.id || "story-1";
        setActiveStoryId(resolvedActiveId);
        lastLoadedStoryIdRef.current = resolvedActiveId;

        const currentStory = loadedStories.find((s) => s.id === resolvedActiveId) || loadedStories[0];
        if (currentStory) {
          setNovelGenre(currentStory.genre || "auto");
          setNovelPronoun(currentStory.pronoun || "auto");
          setCustomNovelPronoun(currentStory.customPronoun || "");
          setCharacterNames(currentStory.characters || []);
          setHonorificTerms(currentStory.honorificTerms || []);
          setCharacterRelationships(currentStory.characterRelationships || []);
        }
        setIsStorageLoaded(true);
      })
      .catch((err) => {
        console.error("Lỗi khởi tạo IndexedDB:", err);
        setIsStorageLoaded(true);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Save stories to IndexedDB whenever updated (after initial load)
  useEffect(() => {
    if (!isStorageLoaded) return;
    saveStoriesToStorage(stories);
  }, [stories, isStorageLoaded]);

  // Save activeStoryId to IndexedDB whenever updated
  useEffect(() => {
    if (!isStorageLoaded) return;
    saveActiveStoryIdToStorage(activeStoryId);
  }, [activeStoryId, isStorageLoaded]);

  // Sync active story settings to working states when activeStoryId changes
  useEffect(() => {
    if (!isStorageLoaded) return;
    if (lastLoadedStoryIdRef.current === activeStoryId) return;

    const active = storiesRef.current.find((s) => s.id === activeStoryId);
    if (active) {
      lastLoadedStoryIdRef.current = activeStoryId;
      setNovelGenre(active.genre || "auto");
      setNovelPronoun(active.pronoun || "auto");
      setCustomNovelPronoun(active.customPronoun || "");
      setCharacterNames(active.characters || []);
      setHonorificTerms(active.honorificTerms || []);
      setCharacterRelationships(active.characterRelationships || []);
    }
  }, [activeStoryId, isStorageLoaded]);

  // Sync working states modifications back to story state
  useEffect(() => {
    if (!isStorageLoaded || activeStoryId !== lastLoadedStoryIdRef.current) {
      return;
    }
    setStories((prev) => {
      const active = prev.find((s) => s.id === activeStoryId);
      if (!active) return prev;

      const isSameGenre = (active.genre || "auto") === novelGenre;
      const isSamePronoun = (active.pronoun || "auto") === novelPronoun;
      const isSameCustom = (active.customPronoun || "") === customNovelPronoun;
      const isSameChars = active.characters === characterNames;
      const isSameHonors = active.honorificTerms === honorificTerms;
      const isSameRels = active.characterRelationships === characterRelationships;

      if (isSameGenre && isSamePronoun && isSameCustom && isSameChars && isSameHonors && isSameRels) {
        return prev;
      }

      return prev.map((s) => {
        if (s.id === activeStoryId) {
          return {
            ...s,
            genre: novelGenre,
            pronoun: novelPronoun,
            customPronoun: customNovelPronoun,
            characters: characterNames,
            honorificTerms: honorificTerms,
            characterRelationships: characterRelationships
          };
        }
        return s;
      });
    });
  }, [novelGenre, novelPronoun, customNovelPronoun, characterNames, honorificTerms, characterRelationships, activeStoryId, isStorageLoaded]);

  // Active story reference
  const activeStory = useMemo(() => stories.find((s) => s.id === activeStoryId) || stories[0], [stories, activeStoryId]);

  const handleStoryMemoryUpdate = useCallback(({ plotSummaryUpdate, storyInsight }: { plotSummaryUpdate?: string; storyInsight?: string }) => {
    if (!plotSummaryUpdate && !storyInsight) return;
    setStories((prev) => {
      const active = prev.find((s) => s.id === activeStoryId);
      if (!active) return prev;
      if (active.autoUpdateMemory === false) return prev;

      let updatedSummary = active.storySummary || "";
      if (plotSummaryUpdate && plotSummaryUpdate.trim()) {
        const cleanPlot = plotSummaryUpdate.trim();
        if (!updatedSummary.includes(cleanPlot)) {
          updatedSummary = updatedSummary ? `${updatedSummary}\n- ${cleanPlot}` : cleanPlot;
          if (updatedSummary.length > 3500) {
            const lines = updatedSummary.split("\n");
            updatedSummary = lines.slice(-15).join("\n");
          }
        }
      }

      const lessons = [...(active.storyLessons || [])];
      if (storyInsight && storyInsight.trim() && !lessons.includes(storyInsight.trim())) {
        lessons.unshift(storyInsight.trim());
        if (lessons.length > 30) {
          lessons.pop();
        }
      }

      return prev.map((s) => {
        if (s.id === activeStoryId) {
          return {
            ...s,
            storySummary: updatedSummary,
            storyLessons: lessons,
            lastLesson: storyInsight?.trim() || s.lastLesson,
            translationCount: (s.translationCount || 0) + 1
          };
        }
        return s;
      });
    });

    if (storyInsight) {
      addApiLog("Bài Học Tác Phẩm", "STORY_WISDOM", `Đã đúc kết bài học: "${storyInsight.slice(0, 50)}..."`, "success");
    }
  }, [activeStoryId, addApiLog]);

  // --- Translation Custom Hook ---
  const {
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
    maxRetryCountdown,
    detectedCharacters,
    setDetectedCharacters,
    detectedHonorifics,
    setDetectedHonorifics,
    detectedRelationships,
    setDetectedRelationships,
    handleTranslate,
    handleImmediateRetry,
    handleStopTranslate
  } = useGeminiTranslation({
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
    characterRelationships,
    setCharacterRelationships,
    storySummary: activeStory?.storySummary || "",
    storyName: activeStory?.name || "",
    onStoryMemoryUpdate: handleStoryMemoryUpdate,
    humanMode,
    trendIntensity,
    emotionalIntensity,
    contentSafetyMode,
    enableTtsEmotionTags,
    enableStoryNarration,
    bypassCensorship,
    autoSaveDetectedCharacters,
    onAddApiLog: addApiLog
  });

  const handleSwapTranslationLanguages = useCallback(() => {
    const nextTarget = sourceLang === "auto" ? (targetLang === "vi" ? "zh" : "vi") : sourceLang;
    setSourceLang(targetLang);
    setTargetLang(nextTarget);
    if (translatedText) {
      setSourceText(translatedText);
      setTranslatedText("");
      setTranslationExplanation("");
    }
  }, [sourceLang, targetLang, translatedText, setTranslatedText, setTranslationExplanation]);

  const handleTranslateClick = useCallback(() => {
    handleTranslate({ forceRetry: true });
  }, [handleTranslate]);

  const handleOpenShortcutsModal = useCallback(() => {
    setShowShortcutsModal(true);
  }, []);

  // --- Global Keyboard Shortcuts Custom Hook ---
  useTranslationShortcuts({
    onTranslate: handleTranslateClick,
    onStopTranslate: handleStopTranslate,
    isTranslating: translateLoading,
    onCopy: () => {
      if (translatedText) {
        navigator.clipboard.writeText(translatedText);
        addApiLog("Phím tắt", "HOTKEY", "Đã sao chép kết quả dịch!", "success");
      }
    },
    onSwap: () => {
      handleSwapTranslationLanguages();
      addApiLog("Phím tắt", "HOTKEY", "Đã đảo ngược chiều dịch!", "success");
    },
    onFocusInput: () => {
      sourceTextareaRef.current?.focus();
      addApiLog("Phím tắt", "HOTKEY", "Đã chuyển tiêu điểm vào vùng nhập liệu gốc", "success");
    },
    onFocusCharacterInput: () => {
      characterOriginalInputRef.current?.focus();
      addApiLog("Phím tắt", "HOTKEY", "Đã chuyển tiêu điểm vào vùng thêm Nhân Vật mới", "success");
    },
    onClearSource: () => {
      setSourceText("");
      addApiLog("Phím tắt", "HOTKEY", "Đã xóa sạch nội dung nguồn", "success");
    },
    onCycleStyle: () => {
      const styles: StyleType[] = ["professional", "office", "daily", "genz", "genz_us"];
      const currentIndex = styles.indexOf(translationStyle);
      const nextIndex = (currentIndex + 1) % styles.length;
      setTranslationStyle(styles[nextIndex]);
      addApiLog(
        "Phím tắt",
        "HOTKEY",
        `Văn phong mới: ${STYLE_DEFINITIONS.find((s) => s.id === styles[nextIndex])?.name}`,
        "success"
      );
    },
    onToggleShortcutsModal: () => {
      setShowShortcutsModal((prev) => !prev);
    },
    canTranslate: Boolean(sourceText.trim()) && !translateLoading
  });

  return (
    <div
      className="min-h-screen bg-slate-900 text-slate-100 flex flex-col selection:bg-purple-500 selection:text-white"
      id="main-app"
    >
      {/* Dynamic Background Accents */}
      <div className="absolute top-0 left-0 right-0 h-[500px] bg-gradient-to-b from-purple-950/20 via-indigo-950/10 to-transparent pointer-events-none -z-10" />

      {/* Header component */}
      <Header onOpenShortcuts={() => setShowShortcutsModal(true)} />

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        {/* Section 1: Hero Banner */}
        <section className="text-center max-w-3xl mx-auto space-y-4 py-4" id="hero-banner">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-800/50 border border-slate-800/80 text-xs font-semibold text-slate-300">
            <Flame className="w-3.5 h-3.5 text-orange-500" />
            <span>Kho slang và meme Việt - Mỹ - Trung có chọn lọc</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white font-display">
            Dịch Thuật Chuyên Nghiệp <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-purple-400 via-pink-400 to-indigo-400 bg-clip-text text-transparent">
              Cợt Nhả Có Duyên · Bắt Trend Đúng Chỗ
            </span>
          </h1>
          <p className="text-base text-slate-400 max-w-2xl mx-auto">
            Giải quyết triệt để rào cản ngôn ngữ mạng. Chuyển ngữ chuẩn học thuật, email công sở sành điệu, hoặc
            biến hóa tài liệu tẻ nhạt thành văn phong "đu trend" Gen Z Việt Nam, lóng Mỹ và mạng xã hội Trung Quốc
            cực mượt với bộ nhớ nhân vật IndexedDB không giới hạn.
          </p>
        </section>

        {/* Section 2: Split-Screen Translation Studio Panel */}
        <section className="scroll-mt-20" id="translator-studio">
          <TranslationPanel
            sourceText={sourceText}
            setSourceText={setSourceText}
            sourceLang={sourceLang}
            setSourceLang={setSourceLang}
            targetLang={targetLang}
            setTargetLang={setTargetLang}
            translationStyle={translationStyle}
            setTranslationStyle={setTranslationStyle}
            translatedText={translatedText}
            setTranslatedText={setTranslatedText}
            translationExplanation={translationExplanation}
            setTranslationExplanation={setTranslationExplanation}
            storyInsight={storyInsight}
            setStoryInsight={setStoryInsight}
            translateLoading={translateLoading}
            translateError={translateError}
            setTranslateError={setTranslateError}
            isQuotaExhausted={isQuotaExhausted}
            retryCountdown={retryCountdown}
            maxRetryCountdown={maxRetryCountdown}
            onTranslate={handleTranslateClick}
            onStopTranslate={handleStopTranslate}
            onImmediateRetry={handleImmediateRetry}
            onSwapLanguages={handleSwapTranslationLanguages}
            humanMode={humanMode}
            setHumanMode={setHumanMode}
            trendIntensity={trendIntensity}
            setTrendIntensity={setTrendIntensity}
            emotionalIntensity={emotionalIntensity}
            setEmotionalIntensity={setEmotionalIntensity}
            contentSafetyMode={contentSafetyMode}
            setContentSafetyMode={setContentSafetyMode}
            enableTtsEmotionTags={enableTtsEmotionTags}
            setEnableTtsEmotionTags={setEnableTtsEmotionTags}
            enableStoryNarration={enableStoryNarration}
            setEnableStoryNarration={setEnableStoryNarration}
            bypassCensorship={bypassCensorship}
            setBypassCensorship={setBypassCensorship}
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
            sourceTextareaRef={sourceTextareaRef}
            characterOriginalInputRef={characterOriginalInputRef}
            onOpenShortcutsModal={handleOpenShortcutsModal}
            onAddApiLog={addApiLog}
          />

          {/* Real-time API Monitor footer */}
          <ApiMonitor apiLogs={apiLogs} apiMonitorStatus={apiMonitorStatus} />
        </section>
      </main>

      {/* Modern High-End Footer */}
      <footer className="mt-16 border-t border-slate-800/80 bg-slate-950/80 py-10 text-slate-500 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left">
          <div className="space-y-1.5">
            <div className="font-bold text-slate-300 flex items-center gap-1.5 justify-center md:justify-start">
              <span>VietTrend Translate CO.</span>
              <span className="px-1.5 py-0.5 rounded text-[8px] font-bold text-emerald-400 bg-emerald-900/30 border border-emerald-900/50">
                ACTIVE
              </span>
            </div>
            <p className="text-slate-400">
              Ứng dụng chuyển ngữ nâng tầm sáng tạo nội dung, hỗ trợ lồng ghép từ lóng Việt văn minh.
            </p>
            <p className="text-[11px] text-slate-500">
              Kiến trúc mô-đun hóa cao cấp, lưu trữ IndexedDB không giới hạn bộ truyện & nhân vật.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] text-slate-400">Dịch thuật an toàn bảo mật tuyệt đối qua máy chủ</p>
            <div className="flex gap-4 items-center justify-center md:justify-end text-slate-400 font-semibold font-mono">
              <span className="hover:text-white cursor-help" title="Tiêu chuẩn dịch thuật bảo mật">
                TLS ENCRYPTED
              </span>
              <span>•</span>
              <span className="hover:text-white cursor-help" title="Lưu trữ IndexedDB bền vững">
                INDEXEDDB
              </span>
              <span>•</span>
              <span className="hover:text-white cursor-help" title="Mô hình AI mới nhất của Google">
                GEMINI AI
              </span>
              <span>•</span>
              <span className="hover:text-white cursor-help" title="Hỗ trợ đa văn phong">
                6 STYLES
              </span>
            </div>
          </div>
        </div>
      </footer>

      {/* Keyboard Shortcuts Modal */}
      {showShortcutsModal && (
        <div
          className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-[9999] flex items-center justify-center p-4"
          id="keyboard-shortcuts-modal"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 shadow-2xl relative space-y-6 animate-fadeIn">
            <button
              type="button"
              onClick={() => setShowShortcutsModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              title="Đóng"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/35 flex items-center justify-center">
                <HelpCircle className="w-5 h-5 text-purple-400" />
              </div>
              <div className="text-left">
                <h3 className="text-lg font-bold text-white">Phím Tắt Biên Dịch Chuyên Nghiệp</h3>
                <p className="text-xs text-slate-400">
                  Tăng tốc độ thao tác cho biên dịch viên và nhà sáng tạo nội dung
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-800 border-y border-slate-800 text-left">
              <div className="py-3 flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-300">Biên dịch AI Cao Cấp</span>
                <kbd className="font-mono bg-slate-950 border border-slate-850 px-2 py-1 rounded text-purple-400 font-bold">
                  Ctrl + Enter
                </kbd>
              </div>
              <div className="py-3 flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-300">Sao chép kết quả dịch song ngữ</span>
                <kbd className="font-mono bg-slate-950 border border-slate-850 px-2 py-1 rounded text-slate-200 font-bold">
                  Alt + C
                </kbd>
              </div>
              <div className="py-3 flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-300">Đảo chiều ngôn ngữ (Nguồn ⇄ Đích)</span>
                <kbd className="font-mono bg-slate-950 border border-slate-850 px-2 py-1 rounded text-slate-200 font-bold">
                  Alt + S
                </kbd>
              </div>
              <div className="py-3 flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-300">Đưa con trỏ vào ô Nhập Văn Bản</span>
                <kbd className="font-mono bg-slate-950 border border-slate-850 px-2 py-1 rounded text-slate-200 font-bold">
                  Alt + I
                </kbd>
              </div>
              <div className="py-3 flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-300">Nhập nhanh Nhân Vật mới</span>
                <kbd className="font-mono bg-slate-950 border border-slate-850 px-2 py-1 rounded text-slate-200 font-bold">
                  Alt + N
                </kbd>
              </div>
              <div className="py-3 flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-300">Xoay vòng thay đổi Văn Phong Dịch</span>
                <kbd className="font-mono bg-slate-950 border border-slate-850 px-2 py-1 rounded text-slate-200 font-bold">
                  Alt + T
                </kbd>
              </div>
              <div className="py-3 flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-300">Xóa sạch văn bản gốc</span>
                <kbd className="font-mono bg-slate-950 border border-slate-850 px-2 py-1 rounded text-slate-200 font-bold">
                  Alt + E
                </kbd>
              </div>
              <div className="py-3 flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-300">Đóng / Mở hướng dẫn phím tắt</span>
                <kbd className="font-mono bg-slate-950 border border-slate-850 px-2 py-1 rounded text-slate-200 font-bold">
                  Alt + K
                </kbd>
              </div>
            </div>

            <div className="p-3.5 bg-purple-950/20 border border-purple-900/30 rounded-xl text-xs text-purple-300 leading-relaxed text-center">
              💡 <strong>Mẹo hay:</strong> Sử dụng phím tắt giúp bạn dịch truyện, chuyển đổi văn phong, đồng bộ
              nhân vật mà không cần phải dùng chuột, tối đa hóa hiệu suất làm việc!
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all cursor-pointer"
              >
                Đã hiểu, đóng lại
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}