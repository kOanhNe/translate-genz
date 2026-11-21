import React, { useState, useEffect } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
  Sparkles,
  BookOpen,
  ChevronDown,
  FolderOpen,
  FileDown,
  Upload,
  RotateCcw,
  Brain,
  Quote,
  GraduationCap,
  Copy,
  Save,
  RefreshCw,
  Settings2,
  Tag,
  FileSpreadsheet,
  Layers
} from "lucide-react";
import {
  Story,
  CharacterName,
  HonorificTerm,
  StoryTerm,
  CharacterRelationship,
  mergeDetectedCharacters,
  mergeDetectedHonorifics,
  mergeDetectedRelationships,
  isBarePronoun,
  isKinshipOrHonorificTerm,
  memoryKey,
  normalizeAliases,
  deduplicateRelationships
} from "../../types";
import type { CharacterMerge } from "../CharacterMergeSuggestions";
import { RelationshipMatrix } from "./RelationshipMatrix";
import { UnifiedCharacterTable } from "./UnifiedCharacterTable";
import { getStoriesBackup, normalizeStoryData, saveStoriesBackup } from "../../services/storage";
import { StoryMemorySheet, type MemorySheet } from "./StoryMemorySheet";
import { replaceStoryCharacters, type DetectedTranslationMemory } from "../../translationMemory";

function mergeConfirmedCharacter(kept: CharacterName, removed: CharacterName): CharacterName {
  const reference = removed.thirdPersonManuallyEdited && !kept.thirdPersonManuallyEdited ? removed : kept;
  return {
    ...kept,
    aliases: normalizeAliases([...(kept.aliases || []), removed.original, ...(removed.aliases || [])], kept.original),
    thirdPerson: reference.thirdPersonManuallyEdited ? reference.thirdPerson : reference.thirdPerson || removed.thirdPerson,
    thirdPersonManuallyEdited: reference.thirdPersonManuallyEdited,
    aliasesManuallyEdited: kept.aliasesManuallyEdited || removed.aliasesManuallyEdited,
    note: kept.note || removed.note
  };
}

function applyCharacterMerge(people: CharacterName[], { keep, remove, suggested }: CharacterMerge): CharacterName[] {
  const keepIndex = people.indexOf(keep);
  const removeIndex = people.indexOf(remove);
  if (keepIndex < 0 || removeIndex < 0 || keepIndex === removeIndex) return people;
  const kept = suggested ? {
    ...keep, ...suggested, manuallyEdited: true,
    mappedManuallyEdited: keep.mappedManuallyEdited || remove.mappedManuallyEdited,
    roleManuallyEdited: keep.roleManuallyEdited || remove.roleManuallyEdited
  } : keep;
  const merged = mergeConfirmedCharacter(kept, remove);
  return people.map((person, index) => index === keepIndex ? merged : person).filter((_, index) => index !== removeIndex);
}

type CharacterRecords = Pick<Story, "characters" | "characterRelationships" | "recentCharacters">;

function getCharacterRecords(story: Story): CharacterRecords {
  const { characters, characterRelationships, recentCharacters } = story;
  return { characters, characterRelationships, recentCharacters };
}

function sameCharacterRecords(story: Story, records: CharacterRecords) {
  return story.characters === records.characters &&
    story.characterRelationships === records.characterRelationships &&
    story.recentCharacters === records.recentCharacters;
}

export interface CharacterMemoryProps {
  sheet: MemorySheet;
  onSheetChange: (sheet: MemorySheet) => void;
  stories: Story[];
  setStories: React.Dispatch<React.SetStateAction<Story[]>>;
  activeStoryId: string;
  setActiveStoryId: (id: string) => void;
  characterNames: CharacterName[];
  setCharacterNames: React.Dispatch<React.SetStateAction<CharacterName[]>>;
  honorificTerms?: HonorificTerm[];
  setHonorificTerms?: React.Dispatch<React.SetStateAction<HonorificTerm[]>>;
  characterRelationships?: CharacterRelationship[];
  setCharacterRelationships?: React.Dispatch<React.SetStateAction<CharacterRelationship[]>>;
  novelGenre: "none" | "auto" | "modern" | "ancient" | "beast" | "abo" | "nien_dai";
  setNovelGenre: (genre: "none" | "auto" | "modern" | "ancient" | "beast" | "abo" | "nien_dai") => void;
  novelPronoun: string;
  setNovelPronoun: (pronoun: string) => void;
  customNovelPronoun: string;
  setCustomNovelPronoun: (pronoun: string) => void;
  detectedCharacters: CharacterName[];
  setDetectedCharacters: React.Dispatch<React.SetStateAction<CharacterName[]>>;
  detectedHonorifics?: HonorificTerm[];
  setDetectedHonorifics?: React.Dispatch<React.SetStateAction<HonorificTerm[]>>;
  detectedRelationships?: CharacterRelationship[];
  setDetectedRelationships?: React.Dispatch<React.SetStateAction<CharacterRelationship[]>>;
  glossary: StoryTerm[];
  setGlossary: React.Dispatch<React.SetStateAction<StoryTerm[]>>;
  detectedTerms: StoryTerm[];
  setDetectedTerms: React.Dispatch<React.SetStateAction<StoryTerm[]>>;
  onApplyMemory: (detected: DetectedTranslationMemory) => void;
  autoSaveDetectedCharacters: boolean;
  setAutoSaveDetectedCharacters: (val: boolean) => void;
  characterOriginalInputRef?: React.RefObject<HTMLInputElement | null>;
  onAddApiLog: (endpoint: string, status: number | string, message: string, type: "success" | "warn" | "error") => void;
}

export const CharacterMemory: React.FC<CharacterMemoryProps> = React.memo(({
  sheet,
  onSheetChange,
  stories,
  setStories,
  activeStoryId,
  setActiveStoryId,
  characterNames,
  setCharacterNames,
  honorificTerms = [],
  setHonorificTerms,
  characterRelationships = [],
  setCharacterRelationships,
  novelGenre,
  setNovelGenre,
  novelPronoun,
  setNovelPronoun,
  customNovelPronoun,
  setCustomNovelPronoun,
  detectedCharacters,
  setDetectedCharacters,
  detectedHonorifics = [],
  setDetectedHonorifics,
  detectedRelationships = [],
  setDetectedRelationships,
  glossary,
  setGlossary,
  detectedTerms,
  setDetectedTerms,
  onApplyMemory,
  autoSaveDetectedCharacters,
  setAutoSaveDetectedCharacters,
  characterOriginalInputRef,
  onAddApiLog
}) => {
  const [showSettings, setShowSettings] = useState(false);
  const [showPlotMemory, setShowPlotMemory] = useState(false);
  const [showAdvancedTables, setShowAdvancedTables] = useState(false);
  const [newStoryName, setNewStoryName] = useState("");
  const [isEditingStoryName, setIsEditingStoryName] = useState(false);
  const [editingStoryNameVal, setEditingStoryNameVal] = useState("");
  const [activeCategoryTab, setActiveCategoryTab] = useState<"honorifics" | "matrix" | "unified">("honorifics");

  // Move single character to honorifics
  const handleMoveSingleCharToHonorific = (char: CharacterName) => {
    const origTrim = char.original.trim();
    const mappedTrim = (char.mapped || char.original).trim();
    const newHon: HonorificTerm = {
      original: origTrim,
      mapped: mappedTrim,
      type: "honorific",
      source: char.source || "manual"
    };
    const currentHonors = activeStory?.honorificTerms || honorificTerms || [];
    const mergedHonors = [...currentHonors.filter(h => h.original.toLowerCase() !== origTrim.toLowerCase()), newHon];
    setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, honorificTerms: mergedHonors } : s));
    if (setHonorificTerms) setHonorificTerms(mergedHonors);
    handleRemoveCharacterName(char.original);
    onAddApiLog("Danh Xưng", "MOVE", `Đã chuyển "${origTrim}" sang Bảng Xưng Hô`, "success");
  };

  // Move single honorific to characters
  const handleMoveSingleHonToCharacter = (hon: HonorificTerm) => {
    const origTrim = hon.original.trim();
    const mappedTrim = (hon.mapped || hon.original).trim();
    const newChar: CharacterName = {
      original: origTrim,
      mapped: mappedTrim,
      role: hon.type === "kinship" ? "Thân tộc / Gia đình" : hon.type === "third_person" ? "Danh xưng ngôi 3" : "Kính ngữ / Chức danh",
      source: hon.source || "manual"
    };
    const updatedChars = [...characterNames.filter(c => c.original.toLowerCase() !== origTrim.toLowerCase()), newChar];
    setCharacterNames(updatedChars);
    setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, characters: updatedChars } : s));
    handleRemoveHonorificTerm(hon.original);
    onAddApiLog("Nhân Vật", "MOVE", `Đã chuyển "${origTrim}" sang Bảng Nhân Vật`, "success");
  };

  // Honorific & Kinship form states
  const [newHonorificOriginal, setNewHonorificOriginal] = useState("");
  const [newHonorificMapped, setNewHonorificMapped] = useState("");
  const [newHonorificType, setNewHonorificType] = useState<"kinship" | "honorific" | "third_person">("kinship");
  const [editingHonorificOriginal, setEditingHonorificOriginal] = useState<string | null>(null);
  const [editHonorificMapped, setEditHonorificMapped] = useState("");
  const [editHonorificType, setEditHonorificType] = useState<"kinship" | "honorific" | "third_person">("kinship");

  // Undo history stack for character merges
  const [characterMergeHistory, setCharacterMergeHistory] = useState<{
    before: CharacterRecords;
    after: CharacterRecords;
  }[]>([]);

  // Story Memory & Wisdom States
  const activeStory = React.useMemo(() => stories.find(s => s.id === activeStoryId) || stories[0], [stories, activeStoryId]);
  const lastMerge = characterMergeHistory.at(-1);
  const canUndoMerge = Boolean(lastMerge && activeStory && sameCharacterRecords(activeStory, lastMerge.after));
  const storyHonorifics = activeStory?.honorificTerms || honorificTerms || [];
  const rawStoryRelationships = activeStory?.characterRelationships || characterRelationships || [];
  const storyRelationships = React.useMemo(() => {
    return deduplicateRelationships(rawStoryRelationships).deduped;
  }, [rawStoryRelationships]);

  const handleSaveRelationships = (newRels: CharacterRelationship[]) => {
    const cleaned = deduplicateRelationships(newRels).deduped;
    if (setCharacterRelationships) {
      setCharacterRelationships(cleaned);
    } else {
      setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, characterRelationships: cleaned } : s));
    }
  };

  // Tự động dọn sạch các cặp xưng hô bị trùng lặp hoặc đảo ngược chiều nếu phát hiện trong bộ nhớ đã lưu
  useEffect(() => {
    if (rawStoryRelationships.length > storyRelationships.length) {
      handleSaveRelationships(storyRelationships);
    }
  }, [rawStoryRelationships.length, storyRelationships.length]);

  const handleApplyDetectedRelationships = (newDetected: CharacterRelationship[]) => {
    const merged = mergeDetectedRelationships(storyRelationships, newDetected, characterNames);
    handleSaveRelationships(merged);
    if (setDetectedRelationships) {
      setDetectedRelationships([]);
    }
  };

  // Check if characterNames currently contains any kinship / honorific terms that should be separated
  const kinshipInCharacters = characterNames.filter(
    c => isKinshipOrHonorificTerm(c.original) || isKinshipOrHonorificTerm(c.mapped)
  );

  const handleMoveKinshipToHonorifics = () => {
    if (kinshipInCharacters.length === 0) return;

    const convertedHonorifics: HonorificTerm[] = kinshipInCharacters.map(c => ({
      original: c.original.trim(),
      mapped: (c.mapped || c.original).trim(),
      type: "kinship",
      source: "manual"
    }));

    const remainingChars = characterNames.filter(
      c => !isKinshipOrHonorificTerm(c.original) && !isKinshipOrHonorificTerm(c.mapped)
    );

    const mergedHonors = mergeDetectedHonorifics(activeStory?.honorificTerms || [], convertedHonorifics);

    setCharacterNames(remainingChars);
    if (setHonorificTerms) {
      setHonorificTerms(mergedHonors);
    }

    setStories(prev => prev.map(s => {
      if (s.id === activeStoryId) {
        return {
          ...s,
          characters: remainingChars,
          honorificTerms: mergedHonors
        };
      }
      return s;
    }));

    onAddApiLog(
      "Danh Xưng",
      "SEPARATE",
      `Đã chuyển ${kinshipInCharacters.length} từ xưng hô (${kinshipInCharacters.map(c => c.mapped || c.original).join(", ")}) sang Bảng Xưng Hô & Danh Xưng Ngôi 3`,
      "success"
    );
  };

  const handleAddHonorificTerm = () => {
    if (!newHonorificOriginal.trim() || !newHonorificMapped.trim()) return;
    const origTrim = newHonorificOriginal.trim();
    const mappedTrim = newHonorificMapped.trim();
    if (isBarePronoun(origTrim)) {
      alert("Hãy đặt đại từ trong ô Cách gọi ngôi ba của từng nhân vật.");
      return;
    }

    const existing = activeStory?.honorificTerms || honorificTerms || [];
    if (existing.some(h => h.original.toLowerCase() === origTrim.toLowerCase())) {
      onAddApiLog("Danh Xưng", "WARN", `Từ xưng hô "${origTrim}" đã tồn tại!`, "warn");
      return;
    }

    const updated: HonorificTerm[] = [
      ...existing,
      {
        original: origTrim,
        mapped: mappedTrim,
        type: newHonorificType,
        source: "manual"
      }
    ];

    setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, honorificTerms: updated } : s));
    if (setHonorificTerms) setHonorificTerms(updated);
    setNewHonorificOriginal("");
    setNewHonorificMapped("");
    onAddApiLog("Danh Xưng", "ADD", `Đã thêm từ xưng hô: "${origTrim}" -> "${mappedTrim}"`, "success");
  };

  const handleRemoveHonorificTerm = (orig: string) => {
    const existing = activeStory?.honorificTerms || honorificTerms || [];
    const updated = existing.filter(h => h.original.toLowerCase() !== orig.toLowerCase());
    setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, honorificTerms: updated } : s));
    if (setHonorificTerms) setHonorificTerms(updated);
    onAddApiLog("Danh Xưng", "REMOVE", `Đã xóa từ xưng hô "${orig}"`, "warn");
  };

  const handleStartEditHonorific = (h: HonorificTerm) => {
    setEditingHonorificOriginal(h.original);
    setEditHonorificMapped(h.mapped);
    setEditHonorificType(h.type || "kinship");
  };

  const handleCancelEditHonorific = () => {
    setEditingHonorificOriginal(null);
  };

  const handleSaveEditHonorific = (orig: string) => {
    if (!editHonorificMapped.trim()) return;
    const existing = activeStory?.honorificTerms || honorificTerms || [];
    const updated = existing.map(h => {
      if (h.original.toLowerCase() === orig.toLowerCase()) {
        return {
          ...h,
          mapped: editHonorificMapped.trim(),
          type: editHonorificType,
          source: "manual" as const
        };
      }
      return h;
    });
    setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, honorificTerms: updated } : s));
    if (setHonorificTerms) setHonorificTerms(updated);
    setEditingHonorificOriginal(null);
    onAddApiLog("Danh Xưng", "EDIT", `Đã cập nhật xưng hô "${orig}" -> "${editHonorificMapped.trim()}"`, "success");
  };
  const [isEditingSummary, setIsEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState(activeStory?.storySummary || "");
  const [copiedLessonIdx, setCopiedLessonIdx] = useState<number | null>(null);
  const [activeMemoryTab, setActiveMemoryTab] = useState<"summary" | "lessons">("summary");

  useEffect(() => {
    if (!isEditingSummary) {
      setSummaryDraft(activeStory?.storySummary || "");
    }
  }, [activeStoryId, activeStory?.storySummary, isEditingSummary]);

  const handleSaveSummary = () => {
    setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, storySummary: summaryDraft } : s));
    setIsEditingSummary(false);
    onAddApiLog("Cốt Truyện", "SUMMARY", `Đã cập nhật tóm tắt cốt truyện của "${activeStory?.name}"`, "success");
  };

  const handleResetSummary = () => {
    if (confirm(`Bạn có chắc muốn xóa toàn bộ bộ nhớ cốt truyện đã tích lũy của "${activeStory?.name}" để bắt đầu lại?`)) {
      setSummaryDraft("");
      setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, storySummary: "" } : s));
      setIsEditingSummary(false);
      onAddApiLog("Cốt Truyện", "RESET", `Đã làm mới bộ nhớ cốt truyện của "${activeStory?.name}"`, "warn");
    }
  };

  const handleToggleAutoMemory = (checked: boolean) => {
    setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, autoUpdateMemory: checked } : s));
    onAddApiLog(
      "Bộ Nhớ Tác Phẩm",
      "TOGGLE",
      checked ? "Đã bật tự động tích lũy cốt truyện & bài học sau mỗi lần dịch" : "Đã tạm dừng tự động tích lũy cốt truyện",
      "success"
    );
  };

  const handleDeleteLesson = (indexToDelete: number) => {
    setStories(prev => prev.map(s => {
      if (s.id !== activeStoryId) return s;
      const filtered = (s.storyLessons || []).filter((_, idx) => idx !== indexToDelete);
      return {
        ...s,
        storyLessons: filtered,
        lastLesson: filtered[0] || ""
      };
    }));
    onAddApiLog("Bài Học", "DELETE", "Đã xóa 1 bài học khỏi bộ nhớ", "success");
  };

  const handleClearAllLessons = () => {
    if (confirm(`Bạn có chắc muốn xóa toàn bộ danh sách bài học đã lưu của "${activeStory?.name}"?`)) {
      setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, storyLessons: [], lastLesson: "" } : s));
      onAddApiLog("Bài Học", "CLEAR", "Đã xóa toàn bộ bài học của truyện này", "warn");
    }
  };

  const handleCopyLessonItem = (lesson: string, idx: number) => {
    navigator.clipboard.writeText(lesson);
    setCopiedLessonIdx(idx);
    setTimeout(() => setCopiedLessonIdx(null), 2000);
    onAddApiLog("Bài Học", "COPY", "Đã sao chép bài học nhân sinh!", "success");
  };

  const handleAddNewStory = () => {
    const name = newStoryName.trim();
    if (!name) return;
    const newId = "story-" + Date.now();
    const newStory: Story = {
      id: newId,
      name,
      genre: "auto",
      pronoun: "auto",
      customPronoun: "",
      characters: [],
      storySummary: "",
      storyLessons: [],
      lastLesson: "",
      translationCount: 0,
      autoUpdateMemory: true
    };
    setStories([...stories, newStory]);
    setActiveStoryId(newId);
    setNewStoryName("");
    onAddApiLog("Quản lý Truyện", "STORY", `Đã tạo bộ truyện mới: "${name}"`, "success");
  };

  const handleDeleteStory = (idToDelete: string) => {
    if (stories.length <= 1) {
      alert("Bạn phải giữ lại ít nhất một câu chuyện/bộ dịch!");
      return;
    }
    const filtered = stories.filter(s => s.id !== idToDelete);
    setStories(filtered);
    if (activeStoryId === idToDelete) {
      setActiveStoryId(filtered[0].id);
    }
  };

  const handleStartRenameStory = () => {
    const active = stories.find(s => s.id === activeStoryId);
    if (active) {
      setEditingStoryNameVal(active.name);
      setIsEditingStoryName(true);
    }
  };

  const handleSaveRenameStory = () => {
    const newName = editingStoryNameVal.trim();
    if (!newName) return;
    setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, name: newName } : s));
    setIsEditingStoryName(false);
  };

  const handleCancelRenameStory = () => {
    setIsEditingStoryName(false);
  };

  const handleExportDataJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(stories, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `danh-sach-truyen-va-nhan-vat-${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    onAddApiLog("Sao Lưu", "EXPORT", "Đã xuất file JSON dữ liệu tất cả bộ truyện (lưu trữ IndexedDB an toàn)!", "success");
  };

  const handleImportDataJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileReader = new FileReader();
    if (e.target.files && e.target.files[0]) {
      fileReader.readAsText(e.target.files[0], "UTF-8");
      fileReader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target?.result as string);
          if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((story) => story?.id && Array.isArray(story.characters))) {
            setStories(normalizeStoryData(parsed));
            setActiveStoryId(parsed[0].id);
            onAddApiLog("Phục Hồi", "IMPORT", `Đã nhập thành công ${parsed.length} bộ truyện vào cơ sở dữ liệu IndexedDB!`, "success");
            alert(`Đã nhập thành công ${parsed.length} bộ truyện từ file JSON!`);
          } else {
            alert("File JSON không hợp lệ hoặc sai định dạng bộ truyện.");
          }
        } catch {
          alert("Lỗi khi đọc file JSON. Vui lòng kiểm tra định dạng file.");
        }
      };
    }
  };

  const handleRestoreFromBackup = async () => {
    const backup = await getStoriesBackup();
    if (backup && Array.isArray(backup) && backup.length > 0) {
      if (!window.confirm("Khôi phục bản sao sẽ thay hồ sơ truyện đang lưu. Bạn muốn tiếp tục?")) return;
      setStories(backup);
      setActiveStoryId(backup[0].id);
      onAddApiLog("Khôi Phục Tự Động", "RESTORE", "Đã khôi phục thành công từ bản sao lưu IndexedDB!", "success");
      alert("Đã khôi phục dữ liệu truyện từ bản sao lưu an toàn thành công!");
    } else {
      alert("Không tìm thấy bản sao lưu trước đó.");
    }
  };

  const handleBackup = async () => {
    try {
      await saveStoriesBackup(stories);
      onAddApiLog("Bộ nhớ truyện", "BACKUP", "Đã lưu bản sao của các hồ sơ hiện tại.", "success");
      alert("Đã tạo bản sao trong trình duyệt.");
    } catch {
      alert("Không tạo được bản sao. Bạn có thể xuất tệp JSON.");
    }
  };

  const applyDetected = () => {
    onApplyMemory({
      detectedCharacters, detectedHonorifics, detectedRelationships, detectedTerms,
      recentCharacters: detectedCharacters.map((character) => character.original).slice(0, 6)
    });
    setDetectedCharacters([]);
    setDetectedHonorifics?.([]);
    setDetectedRelationships?.([]);
    setDetectedTerms([]);
  };

  const handleRemoveCharacterName = (originalValue: string) => {
    setCharacterNames(characterNames.filter((item) => item.original !== originalValue));
  };

  const handleMergeCharacters = (merges: CharacterMerge[]) => {
    if (activeStory?.id !== activeStoryId) return 0;
    const characters = merges.reduce(applyCharacterMerge, activeStory.characters);
    const count = activeStory.characters.length - characters.length;
    if (!count) return 0;
    const before = getCharacterRecords(activeStory);
    const after = getCharacterRecords(replaceStoryCharacters(activeStory, characters));
    setStories((current) => current.map((story) => story.id === activeStoryId && sameCharacterRecords(story, before)
      ? { ...story, ...after }
      : story));
    setCharacterMergeHistory((prev) => [
      ...(canUndoMerge ? prev.slice(-9) : []),
      { before, after }
    ]);
    onAddApiLog("Bộ nhớ truyện", "MERGE", `Đã hợp nhất ${count} cặp nhân vật.`, "success");
    return count;
  };

  const handleUndoCharacterMerge = () => {
    if (!lastMerge || !canUndoMerge) return;
    setStories((current) => current.map((story) => story.id === activeStoryId && sameCharacterRecords(story, lastMerge.after)
      ? { ...story, ...lastMerge.before }
      : story));
    setCharacterMergeHistory((prev) => prev.slice(0, prev.length - 1));
    onAddApiLog("Bộ nhớ truyện", "UNDO", "Đã hoàn tác lần hợp nhất gần nhất.", "success");
  };

  const saveDetectedPerson = (person: CharacterName) => {
    setCharacterNames((current) => mergeDetectedCharacters(current, [person]));
    setDetectedCharacters((current) => current.filter((item) => item !== person));
  };

  return (
    <div className="memory-layout" id="character-memory-panel">
      <StoryMemorySheet
        sheet={sheet} onSheetChange={onSheetChange}
        stories={stories} activeStoryId={activeStoryId} setActiveStoryId={setActiveStoryId}
        people={characterNames} relationships={storyRelationships} glossary={glossary}
        setPeople={setCharacterNames}
        setRelationships={setCharacterRelationships || ((action) => handleSaveRelationships(
          typeof action === "function" ? action(storyRelationships) : action
        ))}
        setGlossary={setGlossary} autoSave={autoSaveDetectedCharacters} setAutoSave={setAutoSaveDetectedCharacters}
        detectedCount={detectedCharacters.length + detectedHonorifics.length + detectedRelationships.length + detectedTerms.length}
        onApplyDetected={applyDetected} originalInputRef={characterOriginalInputRef}
        detectedPeople={detectedCharacters} onSaveDetectedPerson={saveDetectedPerson}
        onMergeCharacters={handleMergeCharacters} onUndoMerge={canUndoMerge ? handleUndoCharacterMerge : undefined}
      />

      <details className="memory-fold" onToggle={(event) => setShowSettings(event.currentTarget.open)}>
        <summary><Settings2 size={17} /> <span>Thiết lập hồ sơ và sao lưu</span> <ChevronDown size={16} /></summary>
        {showSettings && <div className="memory-fold-content space-y-4">
      {/* Novel Genre Selection Tabs */}
      <div className="space-y-3">
        <h3 className="memory-section-title">Thể loại và xưng hô mặc định</h3>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 rounded-lg p-1 border border-memory-line bg-memory-soft">
          {[
            { id: "auto", label: "Tự động" },
            { id: "modern", label: "Hiện đại" },
            { id: "ancient", label: "Cổ đại" },
            { id: "nien_dai", label: "Niên đại" },
            { id: "beast", label: "Thú nhân" },
            { id: "abo", label: "ABO" }
          ].map(genre => (
            <button
              key={genre.id}
              type="button"
              onClick={() => {
                setNovelGenre(genre.id as any);
                setNovelPronoun("auto");
              }}
              aria-pressed={novelGenre === genre.id || (genre.id === "auto" && novelGenre === "none")}
              className="memory-choice"
            >
              {genre.label}
            </button>
          ))}
        </div>

        {/* Pronoun Specific Options */}
        {novelGenre !== "none" && (
          <div className="p-3 bg-memory-soft rounded-xl border border-memory-line space-y-3.5 animate-fadeIn">
            <div className="space-y-1.5">
              <label className="text-[11px] text-memory-muted font-medium block">
                {novelGenre === "auto"
                  ? "🔮 Hệ thống tự tìm ngữ cảnh. Hoặc bạn có thể chỉ định cặp nhân xưng:"
                  : novelGenre === "modern"
                    ? "👉 Chọn cặp nhân xưng thời Hiện đại:"
                    : novelGenre === "ancient"
                      ? "👉 Chọn cặp nhân xưng thời Cổ đại / Cung đình:"
                      : novelGenre === "nien_dai"
                        ? "👉 Chọn cặp nhân xưng bối cảnh Niên Đại / Quân Nhân / Tri Thanh:"
                        : novelGenre === "beast"
                          ? "👉 Chọn cặp nhân xưng thế giới Thú nhân / Dã thú:"
                          : "👉 Chọn cặp nhân xưng bối cảnh ABO / Viễn tưởng:"}
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-[140px] overflow-y-auto pr-1">
                <button
                  type="button"
                  onClick={() => setNovelPronoun("auto")}
                  className={`px-2.5 py-1 text-xs rounded border transition-all cursor-pointer ${
                    novelPronoun === "auto"
                      ? "bg-memory-tint text-memory-accent border-memory-accent font-bold"
                      : "bg-memory-surface text-memory-muted border-memory-line hover:text-memory-ink"
                  }`}
                >
                  🔮 Tự nhận diện ngữ cảnh
                </button>

                {(novelGenre === "auto"
                  ? ["ta - ngươi", "ta - chàng", "ta - nàng", "anh - em", "tôi - cậu", "trẫm - ái khanh", "sư phụ - đồ nhi", "thiếp - chàng", "thê chủ - phu quân", "ta - thê chủ"]
                  : novelGenre === "modern"
                    ? ["tôi - cậu", "tao - mày", "anh - em", "tôi - em", "tôi - anh", "em - chị", "chị - em", "em - anh", "mẹ - con", "ba - con", "dì - con", "chú - tôi/con", "bác - tôi/con"]
                    : novelGenre === "ancient"
                      ? ["ta - ngươi", "ta - chàng", "ta - nàng", "trẫm - ái khanh", "ta - ngài", "thần - bệ hạ", "bản vương - bổn phi", "thiếp - chàng", "phu quân - nương tử", "sư phụ - đồ nhi", "lão nạp - thí chủ", "thê chủ - phu quân"]
                      : novelGenre === "nien_dai"
                        ? ["anh - em", "tôi - em", "ông xã - bà xã", "đồng chí - tôi", "bác - cháu", "thím - cháu", "ta - ngươi"]
                        : novelGenre === "beast"
                          ? ["ta - ngươi", "ta - chàng", "ta - nàng", "phu quân - nương tử", "giống đực - giống cái", "ta - bạn lữ", "thiếu chủ - thuộc hạ", "thê chủ - phu quân", "ta - thê chủ"]
                          : ["anh - em", "hắn - cậu", "Alpha - Omega", "tôi - em", "ngài - tôi", "kẻ thống trị - kẻ quyến rũ"]
                ).map((pair) => (
                  <button
                    key={pair}
                    type="button"
                    onClick={() => setNovelPronoun(pair)}
                    className={`px-2.5 py-1 text-xs rounded border transition-all cursor-pointer ${
                      novelPronoun === pair
                        ? "bg-memory-tint text-memory-accent border-memory-accent font-bold"
                        : "bg-memory-surface text-memory-muted border-memory-line hover:text-memory-ink"
                    }`}
                  >
                    {pair}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setNovelPronoun("custom");
                    if (!customNovelPronoun) setCustomNovelPronoun("ta - các hạ");
                  }}
                  className={`px-2.5 py-1 text-xs rounded border transition-all cursor-pointer ${
                    novelPronoun === "custom"
                      ? "bg-memory-tint text-memory-accent border-memory-accent font-bold"
                      : "bg-memory-surface text-memory-muted border-memory-line hover:text-memory-ink"
                  }`}
                >
                  ✍️ Tự định nghĩa...
                </button>
              </div>
            </div>

            {novelPronoun === "custom" && (
              <div className="pt-1.5 border-t border-memory-line space-y-2">
                <label className="text-[10px] text-memory-accent uppercase tracking-wide font-extrabold block">
                  Nhập nhân xưng tùy biến của bạn:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Ví dụ: ta - các hạ, bổn tôn - vãn bối..."
                    value={customNovelPronoun}
                    onChange={(e) => setCustomNovelPronoun(e.target.value)}
                    className="flex-1 bg-memory-surface border border-memory-line focus:border-memory-accent rounded px-2.5 py-1.5 text-xs text-memory-ink outline-none transition-colors"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Story Profile Management */}
      <div className="pt-4 border-t border-memory-line space-y-4">
        <div className="bg-memory-soft p-3 rounded-xl border border-memory-line space-y-3">
          <h3 className="memory-section-title">Quản lý hồ sơ truyện</h3>

          {isEditingStoryName ? (
            <div className="flex items-center gap-1.5 w-full bg-memory-surface p-1.5 rounded-lg border border-memory-accent">
              <input
                type="text"
                value={editingStoryNameVal}
                onChange={(e) => setEditingStoryNameVal(e.target.value)}
                aria-label="Tên hồ sơ truyện"
                className="flex-1 bg-transparent focus:outline-none px-2 py-1 text-xs text-memory-ink outline-none w-full"
                placeholder="Nhập tên truyện mới..."
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveRenameStory();
                  } else if (e.key === "Escape") {
                    handleCancelRenameStory();
                  }
                }}
              />
              <button
                type="button"
                onClick={handleSaveRenameStory}
                className="p-1 px-2.5 bg-memory-action hover:bg-memory-action-hover text-white rounded font-bold text-xs transition-colors cursor-pointer flex items-center gap-1"
                title="Lưu tên"
              >
                <Check className="w-3.5 h-3.5" /> Lưu
              </button>
              <button
                type="button"
                onClick={handleCancelRenameStory}
                className="p-1 px-2.5 bg-memory-tint hover:bg-memory-tint text-memory-muted rounded text-xs transition-colors cursor-pointer"
                title="Hủy"
              >
                Hủy
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 flex items-center gap-2 flex-wrap min-w-0">
                <span className="text-sm font-semibold wrap-anywhere">{activeStory?.name}</span>
                <button
                  type="button"
                  onClick={handleStartRenameStory}
                  className="px-2.5 py-1.5 bg-memory-surface border border-memory-line hover:bg-memory-tint text-memory-accent rounded transition-all cursor-pointer flex items-center justify-center gap-1"
                  title="Đổi tên bộ truyện này"
                >
                  <Pencil className="w-3.5 h-3.5" /> Đổi tên truyện
                </button>
              </div>

              {stories.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteStory(activeStoryId)}
                  className="px-2.5 py-1.5 bg-memory-danger-fill text-memory-danger hover:bg-memory-danger-fill border border-memory-danger-line hover:border-memory-danger-line rounded text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                  title="Xóa bộ truyện này"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa truyện
                </button>
              )}
            </div>
          )}

          {/* Form to create a new Story profile */}
          <div className="pt-2 border-t border-memory-line flex items-center gap-2">
            <input
              type="text"
              aria-label="Tên truyện mới"
              placeholder="Tên truyện mới"
              value={newStoryName}
              onChange={(e) => setNewStoryName(e.target.value)}
              className="flex-1 min-w-0 bg-memory-surface border border-memory-line focus:border-memory-accent rounded px-2.5 py-1 text-xs text-memory-ink outline-none transition-colors"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddNewStory();
                }
              }}
            />
            <button
              type="button"
              onClick={handleAddNewStory}
              disabled={!newStoryName.trim()}
              className="px-3 py-1 bg-memory-action hover:bg-memory-action-hover disabled:opacity-30 disabled:cursor-not-allowed text-white rounded text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Thêm mới
            </button>
          </div>

          {/* Backup / Export / Import Tools */}
          <div className="pt-2.5 border-t border-memory-line flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] text-memory-muted font-medium flex items-center gap-1">
              <FolderOpen className="w-3 h-3 text-memory-accent" /> Sao lưu dữ liệu truyện:
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleExportDataJSON}
                className="px-2.5 py-1 bg-memory-surface border border-memory-line hover:bg-memory-tint text-memory-accent rounded text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                title="Tải về file sao lưu JSON chứa toàn bộ truyện & nhân vật"
              >
                <FileDown className="w-3 h-3 text-memory-accent" /> Xuất File JSON
              </button>
              <label className="px-2.5 py-1 bg-memory-surface border border-memory-line hover:bg-memory-tint text-memory-accent rounded text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer">
                <Upload className="w-3 h-3 text-memory-accent" /> Nhập File JSON
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportDataJSON}
                  className="sr-only"
                />
              </label>
              <button type="button" onClick={handleBackup}
                className="px-2.5 py-1 bg-memory-surface border border-memory-line text-memory-ink rounded text-[11px]">
                Tạo bản sao
              </button>
              <button
                type="button"
                onClick={handleRestoreFromBackup}
                className="px-2.5 py-1 bg-memory-warning-fill border border-memory-warning-line hover:bg-memory-warning-fill text-memory-warning rounded text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                title="Khôi phục dữ liệu truyện từ bản sao lưu an toàn trong IndexedDB"
              >
                <RotateCcw className="w-3 h-3 text-memory-warning" /> Khôi phục bản sao
              </button>
            </div>
          </div>
        </div>
      </div>
        </div>}
      </details>

      <details className="memory-fold" onToggle={(event) => setShowPlotMemory(event.currentTarget.open)}>
        <summary><Brain size={17} /> <span>Cốt truyện và bài học</span> <ChevronDown size={16} /></summary>
        {showPlotMemory && <div className="memory-fold-content space-y-3" id="story-memory-section">

          {/* Sub-tabs: Cốt truyện vs Kho bài học */}
          <div className="flex items-center justify-between border-b border-memory-line pb-2 flex-wrap gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveMemoryTab("summary")}
                aria-pressed={activeMemoryTab === "summary"}
                className="memory-choice"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Cốt truyện tích lũy</span>
                {activeStory?.storySummary && (
                  <span className="w-1.5 h-1.5 bg-memory-accent rounded-full" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveMemoryTab("lessons")}
                aria-pressed={activeMemoryTab === "lessons"}
                className="memory-choice"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Kho bài học ({activeStory?.storyLessons?.length || 0})</span>
              </button>
            </div>

            {/* Toggle auto-update memory */}
            <label className="sheet-autosave">
                <input
                  type="checkbox"
                  checked={activeStory?.autoUpdateMemory !== false}
                  onChange={(e) => handleToggleAutoMemory(e.target.checked)}
                />
                Tự động tích lũy khi dịch
            </label>
          </div>

          {/* TAB 1: STORY SYNOPSIS MEMORY */}
          {activeMemoryTab === "summary" && (
            <div className="space-y-2.5 animate-fadeIn">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-memory-muted">
                <span>
                  AI dùng bản tóm tắt này làm bối cảnh cho các lần dịch sau.
                </span>
                {summaryDraft && (
                  <span className="whitespace-nowrap text-memory-muted">
                    {summaryDraft.length} ký tự
                  </span>
                )}
              </div>

              <div className="relative">
                <textarea
                  rows={4}
                  aria-label="Tóm tắt cốt truyện"
                  value={summaryDraft}
                  onChange={(e) => {
                    setSummaryDraft(e.target.value);
                    if (!isEditingSummary) setIsEditingSummary(true);
                  }}
                  placeholder="Thêm tóm tắt cốt truyện hoặc bối cảnh…"
                  className="w-full bg-memory-surface border border-memory-line focus:border-memory-accent rounded-xl p-3 text-sm text-memory-ink placeholder:text-memory-muted leading-relaxed resize-y"
                />
              </div>

              <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                <div className="flex items-center gap-2">
                  {isEditingSummary ? (
                    <>
                      <button
                        type="button"
                        onClick={handleSaveSummary}
                        className="px-3 py-1.5 bg-memory-action hover:bg-memory-action-hover text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Lưu thay đổi tóm tắt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSummaryDraft(activeStory?.storySummary || "");
                          setIsEditingSummary(false);
                        }}
                        className="px-3 py-1.5 bg-memory-tint hover:bg-memory-tint text-memory-muted rounded-lg text-xs font-medium transition-all cursor-pointer"
                      >
                        Hủy
                      </button>
                    </>
                  ) : null}
                </div>

                {summaryDraft && (
                  <button
                    type="button"
                    onClick={handleResetSummary}
                    className="px-2.5 py-1 text-memory-danger hover:text-memory-danger hover:bg-memory-danger-fill rounded text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                    title="Xóa tóm tắt cốt truyện này để tích lũy lại từ đầu"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Làm mới bộ nhớ cốt truyện</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: STORY LESSONS & WISDOM */}
          {activeMemoryTab === "lessons" && (
            <div className="space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between text-[11px] text-memory-muted">
                <span>
                  Các bài học nhân sinh, đạo đức và triết lý sống mà AI đã học và chiêm nghiệm được từ truyện "{activeStory?.name}":
                </span>
                {activeStory?.storyLessons && activeStory.storyLessons.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllLessons}
                    className="text-memory-danger hover:text-memory-danger hover:bg-memory-danger-fill px-2 py-0.5 rounded text-[10px] font-medium transition-all cursor-pointer"
                  >
                    Xóa tất cả bài học
                  </button>
                )}
              </div>

              {activeStory?.storyLessons && activeStory.storyLessons.length > 0 ? (
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {activeStory.storyLessons.map((lesson, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-memory-surface border border-memory-line rounded-xl hover:border-memory-line transition-all flex items-start justify-between gap-3 text-xs group"
                    >
                      <div className="flex items-start gap-2.5 flex-1">
                        <Quote className="w-3.5 h-3.5 text-memory-warning shrink-0 mt-0.5 rotate-180" />
                        <p className="text-memory-warning leading-relaxed italic text-[11px] sm:text-xs">
                          "{lesson}"
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => handleCopyLessonItem(lesson, idx)}
                          className="p-1 text-memory-muted hover:text-memory-warning rounded hover:bg-memory-tint transition-colors cursor-pointer"
                          title="Sao chép bài học"
                        >
                          {copiedLessonIdx === idx ? (
                            <Check className="w-3.5 h-3.5 text-memory-accent" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLesson(idx)}
                          className="p-1 text-memory-muted hover:text-memory-danger rounded hover:bg-memory-tint transition-colors cursor-pointer"
                          title="Xóa bài học này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 bg-memory-surface border border-dashed border-memory-line rounded-xl text-center space-y-1">
                  <GraduationCap className="w-6 h-6 text-memory-warning mx-auto" />
                  <p className="text-xs text-memory-muted font-medium">Chưa có bài học nào được lưu cho bộ truyện này.</p>
                  <p className="text-[11px] text-memory-muted">
                    Khi bạn dịch các chương tiếp theo, AI sẽ tự động đúc kết các bài học nhân sinh và lưu trữ vào danh sách này.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>}
      </details>

      <details className="memory-fold" onToggle={(event) => setShowAdvancedTables(event.currentTarget.open)}>
        <summary><FileSpreadsheet size={17} /> <span>Danh xưng và bảng nâng cao</span> <ChevronDown size={16} /></summary>
        {showAdvancedTables && <div className="memory-fold-content space-y-4">
        <div className="space-y-3">
          {/* Kinship migration banner if detected in characterNames */}
          {kinshipInCharacters.length > 0 && (
            <div className="p-3 bg-memory-warning-fill border border-memory-warning-line rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-memory-warning animate-fadeIn shadow-lg">
              <div className="flex items-start gap-2.5">
                <div className="p-1.5 bg-memory-warning-fill text-memory-warning rounded-lg shrink-0 mt-0.5">
                  <Tag className="w-4 h-4 text-memory-warning" />
                </div>
                <div>
                  <p className="font-bold text-memory-warning flex items-center gap-1.5">
                    <span>Phát hiện {kinshipInCharacters.length} từ xưng hô / vai vế trong Danh Sách Nhân Vật:</span>
                  </p>
                  <p className="text-[11px] text-memory-warning leading-relaxed mt-0.5">
                    Các từ như: <strong className="text-memory-ink bg-memory-surface px-1.5 py-0.5 rounded border border-memory-warning-line">{kinshipInCharacters.map(c => c.mapped || c.original).join(", ")}</strong> nên được lưu là từ xưng hô / danh xưng ngôi 3, không phải tên riêng nhân vật.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleMoveKinshipToHonorifics}
                className="px-3.5 py-1.5 bg-memory-warning-fill border border-memory-warning-line hover:bg-memory-soft text-memory-ink font-black rounded-lg text-xs shadow-md transition-all cursor-pointer whitespace-nowrap active:scale-95"
              >
                Chuyển sang Bảng Danh Xưng Ngôi 3 ➔
              </button>
            </div>
          )}

          {/* Sub-tab selection: Tên Nhân Vật vs Xưng Hô & Danh Xưng Ngôi 3 */}
          <nav className="flex flex-wrap items-center gap-1 border-b border-memory-line pb-2" aria-label="Bảng nâng cao">
            <button
              type="button"
              onClick={() => setActiveCategoryTab("honorifics")}
              aria-pressed={activeCategoryTab === "honorifics"}
              className="memory-choice"
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Danh xưng ({storyHonorifics.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategoryTab("matrix")}
              aria-pressed={activeCategoryTab === "matrix"}
              className="memory-choice"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Ma trận xưng hô ({storyRelationships.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategoryTab("unified")}
              aria-pressed={activeCategoryTab === "unified"}
              className="memory-choice"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Tổng hợp và lọc trùng ({characterNames.length + storyHonorifics.length})</span>
            </button>
          </nav>

          {/* TAB 2: HONORIFICS & KINSHIP TERMS MANAGEMENT */}
          {activeCategoryTab === "honorifics" && (
            <div className="space-y-3 animate-fadeIn">
              <div className="bg-memory-surface p-3 rounded-xl border border-memory-warning-line space-y-1">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-memory-warning" />
                  <span className="text-xs font-bold text-memory-warning">
                    Bảng Quy Chuẩn Xưng Hô & Danh Xưng Ngôi 3
                  </span>
                </div>
                <p className="text-[11px] text-memory-muted leading-relaxed">
                  Lưu các từ xưng hô gia đình, thân tộc, kính ngữ hoặc danh xưng ngôi 3 (ví dụ: chú, thím, bác, cô, tiểu thư, thiếu gia, lão gia, phu nhân, tiên sinh, nhị thúc...). AI sẽ áp dụng nhất quán khi dịch mà <strong>không lưu lẫn lộn vào danh sách nhân vật</strong>.
                </p>
              </div>

              {/* Add honorific term inline form */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-memory-soft rounded-xl border border-memory-line">
                <div className="sm:col-span-12 md:col-span-4 space-y-1">
                  <span className="text-[10px] text-memory-muted font-medium block">Từ / Danh xưng gốc:</span>
                  <input
                    type="text"
                    placeholder="Ví dụ: 叔叔, 小姐, 二叔"
                    value={newHonorificOriginal}
                    onChange={(e) => setNewHonorificOriginal(e.target.value)}
                    className="w-full bg-memory-surface border border-memory-line focus:border-memory-warning-line rounded px-2.5 py-1.5 text-xs text-memory-ink outline-none transition-colors"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddHonorificTerm();
                      }
                    }}
                  />
                </div>

                <div className="sm:col-span-12 md:col-span-4 space-y-1">
                  <span className="text-[10px] text-memory-muted font-medium block">Cách dịch / xưng hô tiếng Việt:</span>
                  <input
                    type="text"
                    placeholder="Ví dụ: chú, tiểu thư, nhị thúc"
                    value={newHonorificMapped}
                    onChange={(e) => setNewHonorificMapped(e.target.value)}
                    className="w-full bg-memory-surface border border-memory-line focus:border-memory-warning-line rounded px-2.5 py-1.5 text-xs text-memory-ink outline-none transition-colors"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddHonorificTerm();
                      }
                    }}
                  />
                </div>

                <div className="sm:col-span-12 md:col-span-2 space-y-1">
                  <span className="text-[10px] text-memory-muted font-medium block">Phân loại:</span>
                  <select
                    value={newHonorificType}
                    onChange={(e) => setNewHonorificType(e.target.value as any)}
                    className="w-full bg-memory-surface border border-memory-line text-memory-muted text-xs rounded px-2 py-1.5 outline-none focus:border-memory-warning-line"
                  >
                    <option value="kinship">Thân tộc / Gia đình</option>
                    <option value="honorific">Kính ngữ / Chức danh</option>
                    <option value="third_person">Danh xưng ngôi 3</option>
                  </select>
                </div>

                <div className="sm:col-span-12 md:col-span-2 flex items-end">
                  <button
                    type="button"
                    onClick={handleAddHonorificTerm}
                    disabled={!newHonorificOriginal.trim() || !newHonorificMapped.trim()}
                    className="w-full flex items-center justify-center gap-1 bg-memory-warning-fill hover:bg-memory-warning-fill disabled:opacity-30 disabled:cursor-not-allowed text-memory-ink rounded py-2 text-xs font-black transition-all cursor-pointer shadow-lg shadow-black/20 active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" /> Lưu danh xưng
                  </button>
                </div>
              </div>

              {/* Detected Honorifics from API */}
              {detectedHonorifics && detectedHonorifics.length > 0 && (
                <div className="p-3 bg-memory-warning-fill border border-memory-warning-line rounded-xl space-y-2 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-memory-warning font-bold uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-memory-warning" />
                      Từ xưng hô phát hiện trong văn bản:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const merged = mergeDetectedHonorifics(storyHonorifics, detectedHonorifics);
                        setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, honorificTerms: merged } : s));
                        if (setHonorificTerms) setHonorificTerms(merged);
                        if (setDetectedHonorifics) setDetectedHonorifics([]);
                      }}
                      className="text-[9px] bg-memory-warning-fill hover:bg-memory-warning-fill text-memory-warning border border-memory-warning-line px-2 py-0.5 rounded font-extrabold cursor-pointer transition-colors"
                    >
                      Lưu tất cả vào danh xưng ✅
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {detectedHonorifics.map((det) => {
                      const alreadySaved = storyHonorifics.some(h => h.original.toLowerCase() === det.original.toLowerCase());
                      return (
                        <div key={det.original} className="inline-flex items-center gap-1 bg-memory-surface border border-memory-line rounded px-2 py-1 text-[11px]">
                          <span className="font-semibold text-memory-muted">{det.original}</span>
                          <span className="text-memory-muted">→</span>
                          <span className="font-bold text-memory-warning">{det.mapped}</span>
                          <span className="text-[9px] text-memory-warning bg-memory-warning-fill px-1 rounded">
                            ({det.type === "kinship" ? "thân tộc" : det.type === "honorific" ? "kính ngữ" : "ngôi 3"})
                          </span>
                          {!alreadySaved && (
                            <button
                              type="button"
                              onClick={() => {
                                const merged = mergeDetectedHonorifics(storyHonorifics, [det]);
                                setStories(prev => prev.map(s => s.id === activeStoryId ? { ...s, honorificTerms: merged } : s));
                                if (setHonorificTerms) setHonorificTerms(merged);
                              }}
                              className="ml-1 text-memory-accent hover:text-memory-accent font-extrabold cursor-pointer"
                              title="Lưu nhanh vào danh xưng"
                            >
                              [➕]
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* List of current Honorific Terms */}
              {storyHonorifics.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[280px] overflow-y-auto p-2.5 bg-memory-surface rounded-lg border border-memory-line">
                  {storyHonorifics.map((item) => (
                    <div
                      key={item.original}
                      className={`p-3.5 rounded bg-memory-soft text-xs text-memory-muted hover:border-memory-line transition-all ${
                        editingHonorificOriginal === item.original
                          ? "col-span-1 md:col-span-2 bg-memory-surface border-2 border-memory-warning-line shadow-2xl ring-2 ring-memory-warning/25"
                          : "border border-memory-line"
                      }`}
                    >
                      {editingHonorificOriginal === item.original ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between border-b border-memory-line pb-2">
                            <span className="text-xs font-mono text-memory-warning bg-memory-warning-fill px-2 py-0.5 rounded font-bold">
                              Từ gốc: {item.original}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-memory-muted">Cách dịch / xưng hô:</label>
                              <input
                                type="text"
                                value={editHonorificMapped}
                                onChange={(e) => setEditHonorificMapped(e.target.value)}
                                className="w-full bg-memory-soft border border-memory-line text-memory-ink text-xs rounded-lg px-3 py-1.5 outline-none focus:border-memory-warning-line"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-memory-muted">Phân loại:</label>
                              <select
                                value={editHonorificType}
                                onChange={(e) => setEditHonorificType(e.target.value as any)}
                                className="w-full bg-memory-soft border border-memory-line text-memory-ink text-xs rounded-lg px-2 py-1.5 outline-none focus:border-memory-warning-line"
                              >
                                <option value="kinship">Thân tộc / Gia đình</option>
                                <option value="honorific">Kính ngữ / Chức danh</option>
                                <option value="third_person">Danh xưng ngôi 3</option>
                              </select>
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-memory-line">
                            <button
                              type="button"
                              onClick={handleCancelEditHonorific}
                              className="flex items-center gap-1 px-3 py-1 bg-memory-tint text-memory-muted rounded text-xs"
                            >
                              <X className="w-3.5 h-3.5" /> Hủy
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditHonorific(item.original)}
                              className="flex items-center gap-1 px-3 py-1 bg-memory-warning-fill text-memory-ink font-bold rounded text-xs"
                            >
                              <Check className="w-3.5 h-3.5" /> Lưu
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-memory-warning text-[10px] bg-memory-warning-fill px-1.5 py-0.5 rounded border border-memory-warning-line font-semibold">
                                {item.original}
                              </span>
                              <span className="text-memory-muted font-extrabold">➔</span>
                              <span className="font-bold text-memory-ink bg-memory-surface px-2 py-0.5 rounded border border-memory-line">
                                {item.mapped}
                              </span>
                            </div>
                            <span className="text-[10px] text-memory-warning font-medium">
                              🏷️ {item.type === "kinship" ? "Thân tộc / Gia đình (chú, thím, bác...)" : item.type === "honorific" ? "Kính ngữ (tiểu thư, tiên sinh...)" : "Danh xưng ngôi 3 (hắn, ả, thiếu gia...)"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartEditHonorific(item)}
                              className="text-memory-muted hover:text-memory-warning p-1.5 rounded hover:bg-memory-tint transition-all cursor-pointer"
                              title="Chỉnh sửa"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveHonorificTerm(item.original)}
                              className="text-memory-muted hover:text-memory-danger p-1.5 rounded hover:bg-memory-tint transition-all cursor-pointer"
                              title="Xóa"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[10px] text-memory-muted italic text-center py-3 bg-memory-surface border border-memory-line rounded-lg">
                  Chưa có từ xưng hô hay danh xưng ngôi 3 nào trong bộ truyện này. Nhập ở biểu mẫu phía trên (ví dụ: 叔叔 → chú, 小姐 → tiểu thư, 少爷 → thiếu gia) để AI luôn xưng hô chuẩn xác.
                </p>
              )}
            </div>
          )}

          {/* TAB 3: CHARACTER RELATIONSHIP ADDRESS MATRIX (BẢNG EXCEL MA TRẬN XƯNG HÔ) */}
          {activeCategoryTab === "matrix" && (
            <RelationshipMatrix
              relationships={storyRelationships}
              onSaveRelationships={handleSaveRelationships}
              characterNames={characterNames}
              detectedRelationships={detectedRelationships}
              onApplyDetected={handleApplyDetectedRelationships}
            />
          )}

          {/* TAB 4: UNIFIED CHARACTER & HONORIFIC TABLE (BẢNG TỔNG HỢP & LỌC TRÙNG) */}
          {activeCategoryTab === "unified" && (
            <UnifiedCharacterTable
              characterNames={characterNames}
              honorificTerms={storyHonorifics}
              relationships={storyRelationships}
              onDeleteCharacter={handleRemoveCharacterName}
              onDeleteHonorific={handleRemoveHonorificTerm}
              onMoveCharacterToHonorific={handleMoveSingleCharToHonorific}
              onMoveHonorificToCharacter={handleMoveSingleHonToCharacter}
              onEditHonorific={(h) => {
                setActiveCategoryTab("honorifics");
                handleStartEditHonorific(h);
              }}
            />
          )}
        </div>
        </div>}
      </details>
    </div>
  );
});

CharacterMemory.displayName = "CharacterMemory";
