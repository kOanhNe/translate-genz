import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Activity, ChevronDown, X } from "lucide-react";
import {
  StyleType,
  TrendIntensity,
  EmotionalIntensity,
  ContentSafetyMode,
  CharacterName,
  HonorificTerm,
  CharacterRelationship,
  Story,
  StoryTerm,
  ApiLog,
  type TranslationModelOption,
  deduplicateRelationships,
  mergeDetectedCharacters,
  mergeDetectedHonorifics,
  mergeDetectedRelationships,
  mergeStoryTerms,
  resolveCharacter,
  resolveRelationshipCharacters
} from "./types";
import { replaceStoryCharacters, separateStoryItems, type DetectedTranslationMemory } from "./translationMemory";
import { STYLE_DEFINITIONS } from "./data";
import { Header } from "./components/Header";
import { TranslationPanel } from "./components/TranslationStudio/TranslationPanel";
import type { StorySaveStatus } from "./components/CharacterManager/StoryProfilesDialog";
import { ApiMonitor } from "./components/ApiMonitor";
import { useTranslation } from "./hooks/useTranslation";
import { useTranslationShortcuts } from "./hooks/useTranslationShortcuts";
import { loadTranslationModels } from "./services/translationClient";
import {
  loadStoriesFromStorage,
  saveStoriesToStorage,
  loadActiveStoryIdFromStorage,
  saveActiveStoryIdToStorage,
  DEFAULT_STORIES
} from "./services/storage";

const emptyCharacters: CharacterName[] = [];
const emptyHonorifics: HonorificTerm[] = [];
const emptyRelationships: CharacterRelationship[] = [];
const emptyGlossary: StoryTerm[] = [];
const emptyRecent: string[] = [];

export default function App() {
  // --- Translation Basic State ---
  const [sourceText, setSourceText] = useState("");
  const [translationStyle, setTranslationStyle] = useState<StyleType>("genz");
  const [modelOptions, setModelOptions] = useState<TranslationModelOption[]>([{ value: "auto", label: "Tự động" }]);
  const [preferredModel, setPreferredModel] = useState(() => {
    try {
      return localStorage.getItem("translationModel") || "auto";
    } catch {
      return "auto";
    }
  });
  const translationModel = modelOptions.find(({ value }) => value === preferredModel)?.value || "auto";

  useEffect(() => {
    const controller = new AbortController();
    loadTranslationModels(controller.signal).then((options) => {
      if (!controller.signal.aborted && options.length) setModelOptions(options);
    }).catch(() => {
      // The automatic option still works with older backends or if model discovery is unavailable.
    });
    return () => controller.abort();
  }, []);

  function setTranslationModel(model: string) {
    setPreferredModel(model);
    try {
      localStorage.setItem("translationModel", model);
    } catch {
      // Keep the selected model in this session if browser storage is unavailable.
    }
  }

  const [includeInsights, setIncludeInsights] = useState(false);
  const [activeTab, setActiveTab] = useState<"translate" | "memory">("translate");
  const [showApiMonitor, setShowApiMonitor] = useState(false);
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
      if (saved === "off" || saved === "light" || saved === "balanced" || saved === "bold") {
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
      if (saved === "neutral" || saved === "moderate" || saved === "intense" || saved === "dramatic") {
        return saved;
      }
      return "neutral";
    } catch {
      return "neutral";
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
      return saved !== null ? JSON.parse(saved) === true : false;
    } catch {
      return false;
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

  // --- Stories & Character Memory (IndexedDB via localforage) ---
  const [stories, setStories] = useState<Story[]>(DEFAULT_STORIES);
  const [activeStoryId, setActiveStoryId] = useState<string>("story-1");
  const [isStorageLoaded, setIsStorageLoaded] = useState(false);
  const [storySaveStatus, setStorySaveStatus] = useState<StorySaveStatus>("saved");
  const [storySaveAttempt, setStorySaveAttempt] = useState(0);
  const storySaveQueue = useRef<Promise<void>>(Promise.resolve());
  const lastSaved = useRef<{ stories?: Story[]; activeStoryId?: string }>({});

  const [autoSaveDetectedCharacters, setAutoSaveDetectedCharacters] = useState(() => {
    try {
      return localStorage.getItem("autoSaveDetectedCharacters") !== "false";
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("autoSaveDetectedCharacters", String(autoSaveDetectedCharacters));
    } catch (error) {
      console.warn("Không lưu được tùy chọn tự động ghi nhớ", error);
    }
  }, [autoSaveDetectedCharacters]);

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

  // Write the latest story data before persisting its selected ID.
  useEffect(() => {
    if (!isStorageLoaded) return;
    let current = true;
    setStorySaveStatus("saving");
    storySaveQueue.current = storySaveQueue.current.then(async () => {
      if (!current) return;
      try {
        if (lastSaved.current.stories !== stories) {
          await saveStoriesToStorage(stories);
          lastSaved.current.stories = stories;
        }
        if (lastSaved.current.activeStoryId !== activeStoryId) {
          await saveActiveStoryIdToStorage(activeStoryId);
          lastSaved.current.activeStoryId = activeStoryId;
        }
        if (current) setStorySaveStatus("saved");
      } catch (error) {
        console.error("Lỗi khi lưu hồ sơ truyện:", error);
        if (current) setStorySaveStatus("error");
      }
    });
    return () => { current = false; };
  }, [stories, activeStoryId, isStorageLoaded, storySaveAttempt]);

  const activeStory = useMemo(() => stories.find((story) => story.id === activeStoryId), [stories, activeStoryId]);
  const novelGenre = activeStory?.genre || "auto";
  const novelPronoun = activeStory?.pronoun || "auto";
  const customNovelPronoun = activeStory?.customPronoun || "";
  const characterNames = activeStory?.characters || emptyCharacters;
  const honorificTerms = activeStory?.honorificTerms || emptyHonorifics;
  const characterRelationships = activeStory?.characterRelationships || emptyRelationships;
  const glossary = activeStory?.glossary || emptyGlossary;
  const recentCharacters = activeStory?.recentCharacters || emptyRecent;

  const updateStory = useCallback((update: (story: Story) => Story) => {
    setStories((current) => {
      const index = current.findIndex((story) => story.id === activeStoryId);
      if (index < 0) return current;
      const next = update(current[index]);
      if (next === current[index]) return current;
      const stories = [...current];
      stories[index] = next;
      return stories;
    });
  }, [activeStoryId]);

  const setNovelGenre = useCallback((genre: Story["genre"]) => updateStory((story) => ({ ...story, genre })), [updateStory]);
  const setNovelPronoun = useCallback((pronoun: string) => updateStory((story) => ({ ...story, pronoun })), [updateStory]);
  const setCustomNovelPronoun = useCallback((customPronoun: string) => updateStory((story) => ({ ...story, customPronoun })), [updateStory]);

  const setCharacterNames = useCallback((action: React.SetStateAction<CharacterName[]>) => {
    updateStory((story) => {
      const previous = story.characters || emptyCharacters;
      const characters = typeof action === "function" ? action(previous) : action;
      return characters === previous ? story : replaceStoryCharacters(story, characters);
    });
  }, [updateStory]);
  const setHonorificTerms = useCallback((action: React.SetStateAction<HonorificTerm[]>) => {
    updateStory((story) => ({ ...story, honorificTerms: typeof action === "function" ? action(story.honorificTerms || emptyHonorifics) : action }));
  }, [updateStory]);
  const setCharacterRelationships = useCallback((action: React.SetStateAction<CharacterRelationship[]>) => {
    updateStory((story) => {
      const relationships = typeof action === "function" ? action(story.characterRelationships || emptyRelationships) : action;
      return {
        ...story,
        characterRelationships: deduplicateRelationships(resolveRelationshipCharacters(relationships, story.characters || emptyCharacters)).deduped
      };
    });
  }, [updateStory]);

  const setGlossary = useCallback((action: React.SetStateAction<StoryTerm[]>) => {
    updateStory((story) => {
      const current = story.glossary || emptyGlossary;
      const next = typeof action === "function" ? action(current) : action;
      return separateStoryItems({ ...story, glossary: mergeStoryTerms([], next) });
    });
  }, [updateStory]);

  const applyDetectedMemory = useCallback((detected: DetectedTranslationMemory) => {
    updateStory((story) => {
      const names = story.characters || emptyCharacters;
      const titles = story.honorificTerms || emptyHonorifics;
      const relationships = story.characterRelationships || emptyRelationships;
      const characters = mergeDetectedCharacters(names, detected.detectedCharacters);
      const honorificTerms = mergeDetectedHonorifics(titles, detected.detectedHonorifics);
      const characterRelationships = mergeDetectedRelationships(relationships, detected.detectedRelationships, characters);
      const glossary = mergeStoryTerms(story.glossary || emptyGlossary, detected.detectedTerms);
      const priorRecent = story.recentCharacters || emptyRecent;
      const recent = [...new Set(detected.recentCharacters.map((name) => resolveCharacter(characters, name)?.original)
        .filter((name): name is string => Boolean(name)))].slice(0, 6);
      const recentCharacters = !recent.length || (recent.length === priorRecent.length && recent.every((name, index) => name === priorRecent[index]))
        ? priorRecent : recent;
      if (characters === names && honorificTerms === titles && characterRelationships === relationships &&
          glossary === (story.glossary || emptyGlossary) && recentCharacters === priorRecent) return story;
      return separateStoryItems({ ...story, characters, honorificTerms, characterRelationships, glossary, recentCharacters });
    });
  }, [updateStory]);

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
            const tail = updatedSummary.slice(-3500);
            const nextLine = tail.indexOf("\n");
            updatedSummary = nextLine !== -1 ? tail.slice(nextLine + 1) : tail;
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
    handleImmediateRetry,
    handleStopTranslate,
    resetTranslation
  } = useTranslation({
    sourceText,
    translationModel,
    includeInsights,
    updateStoryMemory: activeStory?.autoUpdateMemory !== false,
    translationStyle,
    novelGenre,
    novelPronoun,
    customNovelPronoun,
    characterNames,
    honorificTerms,
    characterRelationships,
    glossary,
    recentCharacters,
    storySummary: activeStory?.storySummary || "",
    storyName: activeStory?.name || "",
    onStoryMemoryUpdate: handleStoryMemoryUpdate,
    humanMode,
    trendIntensity,
    emotionalIntensity,
    contentSafetyMode,
    enableTtsEmotionTags,
    enableStoryNarration,
    onDetectedMemory: autoSaveDetectedCharacters ? applyDetectedMemory : undefined,
    onAddApiLog: addApiLog
  });

  const handleSelectStory = useCallback((id: string) => {
    if (id !== activeStoryId) resetTranslation();
    setActiveStoryId(id);
  }, [activeStoryId, resetTranslation]);

  const handleTranslateClick = useCallback(() => {
    if (isStorageLoaded && activeTab === "translate") handleTranslate({ forceRetry: true });
  }, [handleTranslate, isStorageLoaded, activeTab]);

  const handleOpenShortcutsModal = useCallback(() => {
    setShowShortcutsModal(true);
  }, []);

  // --- Global Keyboard Shortcuts Custom Hook ---
  useTranslationShortcuts({
    onTranslate: handleTranslateClick,
    onStopTranslate: handleStopTranslate,
    isTranslating: translateLoading,
    onCopy: () => {
      if (!translatedText || !navigator.clipboard) return;
      void navigator.clipboard.writeText(translatedText).then(
        () => addApiLog("Phím tắt", "HOTKEY", "Đã sao chép bản dịch", "success"),
        () => addApiLog("Phím tắt", "COPY_FAILED", "Không thể sao chép vào bảng nhớ tạm", "warn")
      );
    },
    onFocusInput: () => {
      setActiveTab("translate");
      requestAnimationFrame(() => sourceTextareaRef.current?.focus());
      addApiLog("Phím tắt", "HOTKEY", "Đã chuyển tiêu điểm vào vùng nhập liệu gốc", "success");
    },
    onFocusCharacterInput: () => {
      if (activeTab === "memory") characterOriginalInputRef.current?.focus();
      addApiLog("Phím tắt", "HOTKEY", "Đã chuyển tiêu điểm vào ô tìm nhân vật", "success");
    },
    onClearSource: () => {
      if (translateLoading) return;
      setSourceText("");
      addApiLog("Phím tắt", "HOTKEY", "Đã xóa sạch nội dung nguồn", "success");
    },
    onCycleStyle: () => {
      if (translateLoading) return;
      const styles: StyleType[] = ["daily", "professional", "office", "genz"];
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
    onCloseShortcutsModal: showShortcutsModal ? () => setShowShortcutsModal(false) : undefined,
    onToggleShortcutsModal: () => {
      setShowShortcutsModal((prev) => !prev);
    },
    canTranslate: isStorageLoaded && activeTab === "translate" && Boolean(sourceText.trim()) && !translateLoading
  });

  return (
    <div className="workspace" id="main-app">
      <Header onOpenShortcuts={handleOpenShortcutsModal} />
      <main className="workspace-main">
        <section className="workspace-title">
          <h1>Dịch Trung <span aria-hidden="true">→</span><span className="sr-only"> sang </span> Việt</h1>
          <p>Văn bản, chương truyện và phụ đề</p>
        </section>

        <TranslationPanel
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            ready={isStorageLoaded}
            storySaveStatus={storySaveStatus}
            onRetryStorySave={() => setStorySaveAttempt((attempt) => attempt + 1)}
            includeInsights={includeInsights}
            setIncludeInsights={setIncludeInsights}
            sourceText={sourceText}
            setSourceText={setSourceText}
            translationStyle={translationStyle}
            setTranslationStyle={setTranslationStyle}
            translationModel={translationModel}
            setTranslationModel={setTranslationModel}
            modelOptions={modelOptions}
            translationModels={translationModels}
            translatedText={translatedText}
            setTranslatedText={setTranslatedText}
            translationExplanation={translationExplanation}
            setTranslationExplanation={setTranslationExplanation}
            storyInsight={storyInsight}
            setStoryInsight={setStoryInsight}
            translateLoading={translateLoading}
            subtitleProgress={subtitleProgress}
            translateError={translateError}
            setTranslateError={setTranslateError}
            isQuotaExhausted={isQuotaExhausted}
            retryCountdown={retryCountdown}
            onTranslate={handleTranslateClick}
            onStopTranslate={handleStopTranslate}
            onImmediateRetry={handleImmediateRetry}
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
            stories={stories}
            setStories={setStories}
            activeStoryId={activeStoryId}
            setActiveStoryId={handleSelectStory}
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
            glossary={glossary}
            setGlossary={setGlossary}
            detectedTerms={detectedTerms}
            setDetectedTerms={setDetectedTerms}
            onApplyMemory={applyDetectedMemory}
            autoSaveDetectedCharacters={autoSaveDetectedCharacters}
            setAutoSaveDetectedCharacters={setAutoSaveDetectedCharacters}
            sourceTextareaRef={sourceTextareaRef}
            characterOriginalInputRef={characterOriginalInputRef}
            onAddApiLog={addApiLog}
        />

        <details className="workspace-log" onToggle={(event) => setShowApiMonitor(event.currentTarget.open)}>
          <summary><Activity size={16} /> Nhật ký yêu cầu <ChevronDown size={15} /></summary>
          {showApiMonitor && <ApiMonitor apiLogs={apiLogs} apiMonitorStatus={apiMonitorStatus} />}
        </details>
      </main>

      {showShortcutsModal && (
        <div className="shortcut-overlay" onClick={() => setShowShortcutsModal(false)}>
          <section className="shortcut-dialog" role="dialog" aria-modal="true" aria-labelledby="shortcut-title"
            onClick={(event) => event.stopPropagation()}>
            <div>
              <h2 id="shortcut-title">Phím tắt</h2>
              <button type="button" className="quiet-button" aria-label="Đóng" autoFocus onClick={() => setShowShortcutsModal(false)}>
                <X size={19} />
              </button>
            </div>
            <dl>
              {[
                ["Dịch văn bản", "Ctrl / ⌘ + Enter"],
                ["Sao chép bản dịch", "Alt + C"],
                ["Chuyển tới ô nhập", "Alt + I"],
                ["Chuyển tới ô tìm nhân vật", "Alt + N"],
                ["Đổi văn phong", "Alt + T"],
                ["Xóa văn bản gốc", "Alt + E"],
                ["Mở hoặc đóng phím tắt", "Alt + K"],
                ["Dừng dịch hoặc đóng phím tắt", "Esc"]
              ].map(([label, keys]) => <div key={label}><dt>{label}</dt><dd><kbd>{keys}</kbd></dd></div>)}
            </dl>
          </section>
        </div>
      )}
    </div>
  );
}
