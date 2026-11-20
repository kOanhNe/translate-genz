import React, { useState, useEffect } from "react";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
  Undo2,
  Sparkles,
  BookOpen,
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
  sanitizeVietnameseNote,
  deduplicateRelationships
} from "../../types";
import { CharacterMergeSuggestions } from "../CharacterMergeSuggestions";
import { RelationshipMatrix } from "./RelationshipMatrix";
import { UnifiedCharacterTable } from "./UnifiedCharacterTable";
import { getStoriesBackup, normalizeStoryData, saveStoriesBackup } from "../../services/storage";
import { StoryMemorySheet } from "./StoryMemorySheet";
import type { DetectedTranslationMemory } from "../../translationMemory";

function CharacterReferenceFields({ aliases, setAliases, thirdPerson, setThirdPerson }: {
  aliases: string;
  setAliases: (value: string) => void;
  thirdPerson: string;
  setThirdPerson: (value: string) => void;
}) {
  const inputClass = "w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100";
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <label className="block text-xs text-slate-300 space-y-1">
        <span>Tên khác / biệt danh</span>
        <input className={inputClass} value={aliases} onChange={(event) => setAliases(event.target.value)}
          placeholder="Ví dụ: 阿沉, 陆总" />
        <span className="block text-[11px] text-slate-400">Cách nhau bằng dấu phẩy</span>
      </label>
      <label className="block text-xs text-slate-300 space-y-1">
        <span>Cách gọi ngôi ba</span>
        <input className={inputClass} value={thirdPerson} onChange={(event) => setThirdPerson(event.target.value)}
          placeholder="Ví dụ: anh ấy, nàng" />
        <span className="block text-[11px] text-slate-400">Dùng khi lời kể nhắc đến nhân vật này</span>
      </label>
    </div>
  );
}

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

function applyCharacterMerge(people: CharacterName[], kept: CharacterName, removedOriginal: string): CharacterName[] {
  const keepKey = memoryKey(kept.original);
  const removeKey = memoryKey(removedOriginal);
  const keepIndex = people.findIndex((person) => memoryKey(person.original) === keepKey);
  const removeIndex = people.findIndex((person, index) => index !== keepIndex && memoryKey(person.original) === removeKey);
  if (keepIndex < 0 || removeIndex < 0) return people;
  const merged = mergeConfirmedCharacter(kept, people[removeIndex]);
  return people.map((person, index) => index === keepIndex ? merged : person).filter((_, index) => index !== removeIndex);
}

export interface CharacterMemoryProps {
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
  const [showSimilarNames, setShowSimilarNames] = useState(false);
  const [newStoryName, setNewStoryName] = useState("");
  const [isEditingStoryName, setIsEditingStoryName] = useState(false);
  const [editingStoryNameVal, setEditingStoryNameVal] = useState("");
  const [newOriginalName, setNewOriginalName] = useState("");
  const [newMappedName, setNewMappedName] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [newAliases, setNewAliases] = useState("");
  const [newThirdPerson, setNewThirdPerson] = useState("");
  const [characterError, setCharacterError] = useState("");

  const [editingOriginal, setEditingOriginal] = useState<string | null>(null);
  const [editMappedName, setEditMappedName] = useState("");
  const [editRoleName, setEditRoleName] = useState("");
  const [editAliases, setEditAliases] = useState("");
  const [editThirdPerson, setEditThirdPerson] = useState("");

  // Sub-tab selection between Characters, Honorifics, Matrix, and Unified
  const [activeCategoryTab, setActiveCategoryTab] = useState<"characters" | "honorifics" | "matrix" | "unified">("characters");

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
    snapshot: CharacterName[];
    relationships: CharacterRelationship[];
    description: string;
    timestamp: number;
  }[]>([]);

  // Story Memory & Wisdom States
  const activeStory = React.useMemo(() => stories.find(s => s.id === activeStoryId) || stories[0], [stories, activeStoryId]);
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

  const handleAddCharacterName = () => {
    const o = newOriginalName.trim();
    const m = newMappedName.trim();
    const r = newRoleName.trim() || "Chưa rõ";
    if (!o || !m) return;

    if (isBarePronoun(o) || isKinshipOrHonorificTerm(o)) {
      setCharacterError(isBarePronoun(o) ? "Hãy lưu đại từ ở ô Cách gọi ngôi ba của một nhân vật." : "Hãy lưu từ này trong bảng Xưng hô & danh xưng.");
      return;
    }
    const exists = characterNames.some((item) => memoryKey(item.original) === memoryKey(o));
    if (exists) {
      setCharacterError(`Nhân vật "${o}" đã xuất hiện trong bộ nhớ rồi, không thể thêm trùng lặp nữa.`);
      setTimeout(() => setCharacterError(""), 5000);
      return;
    }

    setCharacterError("");
    const isRoleGiven = r !== "Chưa rõ";
    const aliases = normalizeAliases(newAliases.split(/[,，、\n]/), o);
    const thirdPerson = newThirdPerson.trim();
    setCharacterNames([...characterNames, {
      original: o,
      mapped: m,
      role: r,
      aliases,
      thirdPerson: thirdPerson || undefined,
      aliasesManuallyEdited: aliases.length > 0,
      thirdPersonManuallyEdited: Boolean(thirdPerson),
      source: "manual",
      manuallyEdited: true,
      mappedManuallyEdited: true,
      roleManuallyEdited: isRoleGiven
    }]);
    setNewOriginalName("");
    setNewMappedName("");
    setNewRoleName("");
    setNewAliases("");
    setNewThirdPerson("");
    onAddApiLog("Nhân Vật", "ADD", `Đã thêm nhân vật "${o}" → "${m}" (${r})`, "success");
  };

  const handleRemoveCharacterName = (originalValue: string) => {
    setCharacterNames(characterNames.filter((item) => item.original !== originalValue));
  };

  const handleStartEditCharacter = (item: CharacterName) => {
    setEditingOriginal(item.original);
    setEditMappedName(item.mapped);
    setEditRoleName(item.role || "");
    setEditAliases(item.aliases?.join(", ") || "");
    setEditThirdPerson(item.thirdPerson || "");
  };

  const handleSaveEditCharacter = (original: string) => {
    const m = editMappedName.trim();
    const r = editRoleName.trim() || "Chưa rõ";
    if (!m) return;
    const aliases = normalizeAliases(editAliases.split(/[,，、\n]/), original);
    const thirdPerson = editThirdPerson.trim() || undefined;

    setCharacterNames(characterNames.map(item => {
      if (item.original === original) {
        const mappedChanged = item.mapped !== m || item.mappedManuallyEdited === true;
        const roleChanged = (item.role || "Chưa rõ") !== r || item.roleManuallyEdited === true;
        return {
          ...item,
          original,
          mapped: m,
          role: r,
          aliases,
          thirdPerson,
          aliasesManuallyEdited: item.aliasesManuallyEdited || aliases.join(", ") !== (item.aliases?.join(", ") || ""),
          thirdPersonManuallyEdited: item.thirdPersonManuallyEdited || thirdPerson !== item.thirdPerson,
          source: "manual",
          manuallyEdited: true,
          mappedManuallyEdited: mappedChanged,
          roleManuallyEdited: roleChanged
        };
      }
      return item;
    }));
    setEditingOriginal(null);
    setEditMappedName("");
    setEditRoleName("");
  };

  const handleCancelEditCharacter = () => {
    setEditingOriginal(null);
    setEditMappedName("");
    setEditRoleName("");
  };

  const handleMergeCharacter = (keptCharacter: CharacterName, removedOriginal: string) => {
    const desc = `Hợp nhất "${removedOriginal}" vào "${keptCharacter.original}" (Tên dịch: "${keptCharacter.mapped}")`;
    setCharacterMergeHistory((prev) => [
      ...prev.slice(-9),
      {
        snapshot: characterNames,
        relationships: storyRelationships,
        description: desc,
        timestamp: Date.now()
      }
    ]);

    setCharacterNames((prev) => applyCharacterMerge(prev, keptCharacter, removedOriginal));

    onAddApiLog(
      "Hợp nhất Nhân Vật",
      "CHARACTER_MEMORY",
      `Đã hợp nhất "${removedOriginal}" vào "${keptCharacter.original}"`,
      "success"
    );
  };

  const handleMergeAllCharacters = (merges: { keptCharacter: CharacterName; removedOriginal: string }[]) => {
    const desc = `Hợp nhất hàng loạt ${merges.length} cặp nhân vật`;
    setCharacterMergeHistory((prev) => [
      ...prev.slice(-9),
      {
        snapshot: characterNames,
        relationships: storyRelationships,
        description: desc,
        timestamp: Date.now()
      }
    ]);

    setCharacterNames((prev) => merges.reduce((current, merge) =>
      applyCharacterMerge(current, merge.keptCharacter, merge.removedOriginal), prev));

    onAddApiLog(
      "Hợp nhất Hàng Loạt",
      "CHARACTER_MEMORY",
      `Đã tự động hợp nhất ${merges.length} cặp nhân vật trùng lặp!`,
      "success"
    );
  };

  const handleUndoCharacterMerge = () => {
    if (characterMergeHistory.length === 0) return;
    const last = characterMergeHistory[characterMergeHistory.length - 1];
    setCharacterNames(last.snapshot);
    handleSaveRelationships(last.relationships);
    setCharacterMergeHistory((prev) => prev.slice(0, prev.length - 1));
    onAddApiLog(
      "Hoàn Tác Nhân Vật",
      "UNDO",
      `Đã khôi phục lại danh sách nhân vật trước khi: ${last.description}`,
      "success"
    );
  };

  return (
    <div className="space-y-4" id="character-memory-panel">
      <StoryMemorySheet
        stories={stories} activeStoryId={activeStoryId} setActiveStoryId={setActiveStoryId}
        people={characterNames} relationships={storyRelationships} glossary={glossary}
        setPeople={setCharacterNames}
        setRelationships={setCharacterRelationships || ((action) => handleSaveRelationships(
          typeof action === "function" ? action(storyRelationships) : action
        ))}
        setGlossary={setGlossary} autoSave={autoSaveDetectedCharacters} setAutoSave={setAutoSaveDetectedCharacters}
        detectedCount={detectedCharacters.length + detectedHonorifics.length + detectedRelationships.length + detectedTerms.length}
        onApplyDetected={applyDetected} originalInputRef={characterOriginalInputRef}
      />

      <details className="memory-fold" onToggle={(event) => setShowSimilarNames(event.currentTarget.open)}>
        <summary>Phát hiện tên tương đồng</summary>
        {showSimilarNames && <CharacterMergeSuggestions characterNames={characterNames} onMerge={handleMergeCharacter}
          onMergeAll={handleMergeAllCharacters} onUndo={handleUndoCharacterMerge} canUndo={characterMergeHistory.length > 0}
          lastMergeDesc={characterMergeHistory.at(-1)?.description} showEmpty />}
      </details>

      <details className="memory-fold" onToggle={(event) => setShowSettings(event.currentTarget.open)}>
        <summary>Thiết lập hồ sơ, danh xưng và sao lưu</summary>
        {showSettings && <div className="space-y-4 pt-4">
      {/* Novel Genre Selection Tabs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-pulse" />
            Nhân Xưng Dịch Truyện (Xưng Hô) 📖
          </span>
          <span className="text-[10px] bg-indigo-950/40 text-indigo-300 border border-indigo-900 px-2 py-0.5 rounded uppercase font-bold tracking-wider">
            Đặc quyền dịch Novel
          </span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 rounded-lg p-1 border border-slate-800/60 bg-slate-900/60">
          {[
            { id: "auto", label: "Auto 🔮" },
            { id: "modern", label: "Hiện đại 🏙️" },
            { id: "ancient", label: "Cổ đại 🏯" },
            { id: "nien_dai", label: "Niên đại 🕰️" },
            { id: "beast", label: "Thú nhân 🐾" },
            { id: "abo", label: "ABO 🧬" }
          ].map(genre => (
            <button
              key={genre.id}
              type="button"
              onClick={() => {
                setNovelGenre(genre.id as any);
                setNovelPronoun("auto");
              }}
              className={`py-1.5 text-[10px] sm:text-xs font-semibold rounded-md transition-all cursor-pointer ${
                novelGenre === genre.id || (genre.id === "auto" && novelGenre === "none")
                  ? "bg-purple-600 text-white shadow font-bold"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/30"
              }`}
            >
              {genre.label}
            </button>
          ))}
        </div>

        {/* Pronoun Specific Options */}
        {novelGenre !== "none" && (
          <div className="p-3 bg-slate-900/30 rounded-xl border border-slate-800/80 space-y-3.5 animate-fadeIn">
            <div className="space-y-1.5">
              <label className="text-[11px] text-slate-400 font-medium block">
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
                      ? "bg-purple-950/80 text-purple-300 border-purple-500 font-bold"
                      : "bg-slate-950/40 text-slate-400 border-slate-850 hover:border-slate-800 hover:text-slate-200"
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
                        ? "bg-indigo-950/80 text-indigo-300 border-indigo-500 font-bold"
                        : "bg-slate-950/40 text-slate-400 border-slate-850 hover:border-slate-800 hover:text-slate-200"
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
                      ? "bg-indigo-950/80 text-indigo-300 border-indigo-500 font-bold"
                      : "bg-slate-950/40 text-slate-400 border-slate-850 hover:border-slate-800 hover:text-slate-200"
                  }`}
                >
                  ✍️ Tự định nghĩa...
                </button>
              </div>
            </div>

            {novelPronoun === "custom" && (
              <div className="pt-1.5 border-t border-slate-800/40 space-y-2">
                <label className="text-[10px] text-indigo-400 uppercase tracking-wide font-extrabold block">
                  Nhập nhân xưng tùy biến của bạn:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Ví dụ: ta - các hạ, bổn tôn - vãn bối..."
                    value={customNovelPronoun}
                    onChange={(e) => setCustomNovelPronoun(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-800 hover:border-slate-700/80 focus:border-purple-500 rounded px-2.5 py-1.5 text-xs text-slate-100 outline-none transition-colors"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Story Profile Management */}
      <div className="pt-4 border-t border-slate-800/60 space-y-4">
        <div className="bg-slate-900/50 p-3 rounded-xl border border-slate-800/80 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-[11px] text-purple-400 uppercase font-extrabold tracking-wider flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-purple-400" />
              Đang mở bộ truyện:
            </label>
            <span className="text-[10px] text-emerald-400 font-mono">
              IndexedDB Storage (Dung lượng lớn)
            </span>
          </div>

          {isEditingStoryName ? (
            <div className="flex items-center gap-1.5 w-full bg-slate-950 p-1.5 rounded-lg border border-purple-500">
              <input
                type="text"
                value={editingStoryNameVal}
                onChange={(e) => setEditingStoryNameVal(e.target.value)}
                className="flex-1 bg-transparent focus:outline-none px-2 py-1 text-xs text-slate-100 outline-none w-full"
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
                className="p-1 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-bold text-xs transition-colors cursor-pointer flex items-center gap-1"
                title="Lưu tên"
              >
                <Check className="w-3.5 h-3.5" /> Lưu
              </button>
              <button
                type="button"
                onClick={handleCancelRenameStory}
                className="p-1 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-xs transition-colors cursor-pointer"
                title="Hủy"
              >
                Hủy
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 flex gap-2">
                <select
                  value={activeStoryId}
                  onChange={(e) => setActiveStoryId(e.target.value)}
                  className="flex-1 bg-slate-950 border border-slate-800 hover:border-slate-700/80 focus:border-purple-500 rounded px-2.5 py-1.5 text-xs text-slate-100 outline-none transition-colors"
                >
                  {stories.map(s => (
                    <option key={s.id} value={s.id}>
                      📖 {s.name} ({s.characters ? s.characters.length : 0} nhân vật)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleStartRenameStory}
                  className="px-2.5 py-1.5 bg-slate-950 border border-slate-800 hover:border-slate-700/80 hover:bg-slate-900 text-purple-400 rounded transition-all cursor-pointer flex items-center justify-center gap-1"
                  title="Đổi tên bộ truyện này"
                >
                  <Pencil className="w-3.5 h-3.5" /> Sửa tên
                </button>
              </div>

              {stories.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteStory(activeStoryId)}
                  className="px-2.5 py-1.5 bg-red-950/20 text-red-400 hover:bg-red-950/45 border border-red-900/40 hover:border-red-800 rounded text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                  title="Xóa bộ truyện này"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa truyện
                </button>
              )}
            </div>
          )}

          {/* Form to create a new Story profile */}
          <div className="pt-2 border-t border-slate-800/40 flex items-center gap-2">
            <input
              type="text"
              placeholder="Tạo bộ truyện mới... (ví dụ: Vũ Thần)"
              value={newStoryName}
              onChange={(e) => setNewStoryName(e.target.value)}
              className="flex-1 bg-slate-950/60 border border-slate-800 hover:border-slate-700/80 focus:border-indigo-500 rounded px-2.5 py-1 text-xs text-slate-200 outline-none transition-colors"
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
              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 disabled:cursor-not-allowed text-white rounded text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Thêm mới
            </button>
          </div>

          {/* Backup / Export / Import Tools */}
          <div className="pt-2.5 border-t border-slate-800/60 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400 font-medium flex items-center gap-1">
              <FolderOpen className="w-3 h-3 text-indigo-400" /> Sao lưu dữ liệu truyện:
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleExportDataJSON}
                className="px-2.5 py-1 bg-slate-950 border border-slate-800 hover:border-slate-700 hover:bg-slate-900 text-indigo-300 rounded text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                title="Tải về file sao lưu JSON chứa toàn bộ truyện & nhân vật"
              >
                <FileDown className="w-3 h-3 text-indigo-400" /> Xuất File JSON
              </button>
              <label className="px-2.5 py-1 bg-slate-950 border border-slate-800 hover:border-slate-700 hover:bg-slate-900 text-emerald-300 rounded text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer">
                <Upload className="w-3 h-3 text-emerald-400" /> Nhập File JSON
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportDataJSON}
                  className="hidden"
                />
              </label>
              <button type="button" onClick={handleBackup}
                className="px-2.5 py-1 bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-200 rounded text-[11px]">
                Tạo bản sao
              </button>
              <button
                type="button"
                onClick={handleRestoreFromBackup}
                className="px-2.5 py-1 bg-amber-950/40 border border-amber-800/60 hover:bg-amber-950/80 text-amber-300 rounded text-[11px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                title="Khôi phục dữ liệu truyện từ bản sao lưu an toàn trong IndexedDB"
              >
                <RotateCcw className="w-3 h-3 text-amber-400" /> Khôi phục bản sao
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Story Memory & Moral Lessons Section */}
      <div className="pt-2 border-t border-slate-800/60 space-y-3" id="story-memory-section">
        <div className="bg-slate-900/60 p-3.5 rounded-xl border border-indigo-900/40 space-y-3.5 shadow-md">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-indigo-900/40 text-indigo-300 rounded-lg border border-indigo-700/50">
                <Brain className="w-4 h-4 text-indigo-300" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                  <span>Bộ Nhớ Cốt Truyện & Bài Học Tác Phẩm</span>
                  <span className="text-[10px] bg-purple-950/80 text-purple-300 border border-purple-800/60 px-1.5 py-0.2 rounded font-mono font-bold">
                    {activeStory?.name}
                  </span>
                </span>
                <span className="text-[10px] text-slate-400">
                  Tự động ghi nhớ sau mỗi lần dịch để lần sau dịch mượt mà, đúng mạch truyện và đúc kết chiêm nghiệm.
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] bg-slate-950 border border-slate-800 text-slate-300 px-2 py-0.5 rounded font-mono">
                Dịch: <strong className="text-indigo-400">{activeStory?.translationCount || 0}</strong> lần
              </span>
            </div>
          </div>

          {/* Sub-tabs: Cốt truyện vs Kho bài học */}
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2 flex-wrap gap-2">
            <div className="flex items-center gap-1 bg-slate-950/80 p-0.5 rounded-lg border border-slate-800/80">
              <button
                type="button"
                onClick={() => setActiveMemoryTab("summary")}
                className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeMemoryTab === "summary"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Cốt truyện tích lũy</span>
                {activeStory?.storySummary && (
                  <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveMemoryTab("lessons")}
                className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeMemoryTab === "lessons"
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Kho bài học ({activeStory?.storyLessons?.length || 0})</span>
              </button>
            </div>

            {/* Toggle auto-update memory */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-300 font-medium">Tự động tích lũy khi dịch:</span>
              <label className="relative inline-flex items-center cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={activeStory?.autoUpdateMemory !== false}
                  onChange={(e) => handleToggleAutoMemory(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-8 h-4 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3.5 after:transition-all peer-checked:bg-indigo-600 peer-checked:after:bg-white"></div>
              </label>
            </div>
          </div>

          {/* TAB 1: STORY SYNOPSIS MEMORY */}
          {activeMemoryTab === "summary" && (
            <div className="space-y-2.5 animate-fadeIn">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  Bối cảnh này được tự động nạp cho AI ở các lần dịch sau để giữ phong cách xưng hô và mạch truyện chuẩn xác:
                </span>
                {summaryDraft && (
                  <span className="font-mono text-[10px] text-emerald-400">
                    {summaryDraft.length} ký tự
                  </span>
                )}
              </div>

              <div className="relative">
                <textarea
                  rows={4}
                  value={summaryDraft}
                  onChange={(e) => {
                    setSummaryDraft(e.target.value);
                    if (!isEditingSummary) setIsEditingSummary(true);
                  }}
                  placeholder="Chưa có ghi nhớ cốt truyện cho tác phẩm này. Sau khi bạn dịch các chương hoặc đoạn thoại, AI sẽ tự động học và ghi nhớ diễn biến chính vào đây. Bạn cũng có thể tự gõ tóm tắt cốt truyện hoặc bối cảnh tại đây..."
                  className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700/80 focus:border-indigo-500 rounded-xl p-3 text-xs text-slate-200 placeholder:text-slate-600 leading-relaxed outline-none transition-colors resize-y"
                />
              </div>

              <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
                <div className="flex items-center gap-2">
                  {isEditingSummary ? (
                    <>
                      <button
                        type="button"
                        onClick={handleSaveSummary}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95"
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
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-medium transition-all cursor-pointer"
                      >
                        Hủy
                      </button>
                    </>
                  ) : (
                    <span className="text-[10px] text-slate-500 italic">
                      💡 Mẹo: Bạn có thể bấm vào khung văn bản trên để tự sửa/bổ sung chi tiết cốt truyện theo ý muốn.
                    </span>
                  )}
                </div>

                {summaryDraft && (
                  <button
                    type="button"
                    onClick={handleResetSummary}
                    className="px-2.5 py-1 text-red-400/80 hover:text-red-300 hover:bg-red-950/40 rounded text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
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
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  Các bài học nhân sinh, đạo đức và triết lý sống mà AI đã học và chiêm nghiệm được từ truyện "{activeStory?.name}":
                </span>
                {activeStory?.storyLessons && activeStory.storyLessons.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllLessons}
                    className="text-red-400/80 hover:text-red-300 hover:bg-red-950/40 px-2 py-0.5 rounded text-[10px] font-medium transition-all cursor-pointer"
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
                      className="p-3 bg-slate-950/70 border border-purple-900/30 rounded-xl hover:border-purple-800/60 transition-all flex items-start justify-between gap-3 text-xs group"
                    >
                      <div className="flex items-start gap-2.5 flex-1">
                        <Quote className="w-3.5 h-3.5 text-amber-400/80 shrink-0 mt-0.5 rotate-180" />
                        <p className="text-amber-100/90 leading-relaxed italic text-[11px] sm:text-xs">
                          "{lesson}"
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => handleCopyLessonItem(lesson, idx)}
                          className="p-1 text-slate-400 hover:text-amber-300 rounded hover:bg-slate-900 transition-colors cursor-pointer"
                          title="Sao chép bài học"
                        >
                          {copiedLessonIdx === idx ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLesson(idx)}
                          className="p-1 text-slate-500 hover:text-rose-400 rounded hover:bg-slate-900 transition-colors cursor-pointer"
                          title="Xóa bài học này"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 bg-slate-950/40 border border-dashed border-slate-800 rounded-xl text-center space-y-1">
                  <GraduationCap className="w-6 h-6 text-amber-400/50 mx-auto" />
                  <p className="text-xs text-slate-400 font-medium">Chưa có bài học nào được lưu cho bộ truyện này.</p>
                  <p className="text-[11px] text-slate-500">
                    Khi bạn dịch các chương tiếp theo, AI sẽ tự động đúc kết các bài học nhân sinh và lưu trữ vào danh sách này.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Character Database Core */}
      <div className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-purple-900/30 text-purple-300 rounded-lg border border-purple-800/40">
              <Users className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-slate-200">
              Quản Lý Nhân Vật ({characterNames.length})
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {characterMergeHistory.length > 0 && (
              <button
                type="button"
                onClick={handleUndoCharacterMerge}
                className="flex items-center gap-1.5 px-3 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 rounded text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-95 animate-fadeIn"
                title={`Khôi phục danh sách nhân vật trước khi: ${characterMergeHistory[characterMergeHistory.length - 1].description}`}
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Hoàn tác (Undo)</span>
                <span className="text-[10px] bg-amber-400 text-slate-950 px-1.5 py-0.2 rounded-full font-black">
                  {characterMergeHistory.length}
                </span>
              </button>
            )}

            <span className="text-[10px] bg-emerald-950/40 text-emerald-300 border border-emerald-900/60 px-2.5 py-0.5 rounded font-mono uppercase font-bold tracking-wider">
              {characterNames.length} nhân vật trong bộ nhớ
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {/* Kinship migration banner if detected in characterNames */}
          {kinshipInCharacters.length > 0 && (
            <div className="p-3 bg-gradient-to-r from-amber-950/70 via-purple-950/50 to-slate-900 border border-amber-600/60 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-200 animate-fadeIn shadow-lg">
              <div className="flex items-start gap-2.5">
                <div className="p-1.5 bg-amber-500/20 text-amber-300 rounded-lg shrink-0 mt-0.5">
                  <Tag className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <p className="font-bold text-amber-100 flex items-center gap-1.5">
                    <span>Phát hiện {kinshipInCharacters.length} từ xưng hô / vai vế trong Danh Sách Nhân Vật:</span>
                  </p>
                  <p className="text-[11px] text-amber-200/90 leading-relaxed mt-0.5">
                    Các từ như: <strong className="text-white bg-slate-950/80 px-1.5 py-0.5 rounded border border-amber-800/40">{kinshipInCharacters.map(c => c.mapped || c.original).join(", ")}</strong> nên được lưu là từ xưng hô / danh xưng ngôi 3, không phải tên riêng nhân vật.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleMoveKinshipToHonorifics}
                className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-lg text-xs shadow-md transition-all cursor-pointer whitespace-nowrap active:scale-95"
              >
                Chuyển sang Bảng Danh Xưng Ngôi 3 ➔
              </button>
            </div>
          )}

          {/* Sub-tab selection: Tên Nhân Vật vs Xưng Hô & Danh Xưng Ngôi 3 */}
          <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
            <button
              type="button"
              onClick={() => setActiveCategoryTab("characters")}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                activeCategoryTab === "characters"
                  ? "bg-purple-600 text-white shadow-md shadow-purple-900/30"
                  : "text-slate-400 hover:text-slate-200 bg-slate-950/80 border border-slate-800"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Tên Nhân Vật ({characterNames.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategoryTab("honorifics")}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                activeCategoryTab === "honorifics"
                  ? "bg-amber-600 text-slate-950 shadow-md shadow-amber-900/30 font-black"
                  : "text-slate-400 hover:text-slate-200 bg-slate-950/80 border border-slate-800"
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Bảng Xưng Hô & Danh Xưng Ngôi 3 ({storyHonorifics.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategoryTab("matrix")}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                activeCategoryTab === "matrix"
                  ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/40 font-black"
                  : "text-slate-400 hover:text-slate-200 bg-slate-950/80 border border-slate-800"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Bảng Excel Ma Trận Xưng Hô ({storyRelationships.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategoryTab("unified")}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                activeCategoryTab === "unified"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-900/40 font-black"
                  : "text-slate-400 hover:text-slate-200 bg-slate-950/80 border border-slate-800"
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-indigo-300" />
              <span>Bảng Tổng Hợp & Lọc Trùng ({characterNames.length + storyHonorifics.length})</span>
            </button>
          </div>

          {/* TAB 1: CHARACTERS LIST & MANAGEMENT */}
          {activeCategoryTab === "characters" && (
            <div className="space-y-3 animate-fadeIn">
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Mỗi truyện có bộ tên, biệt danh và ngôi ba riêng. AI dùng lại các cách gọi đã lưu trong những phần tiếp theo.
              </p>

              {/* Automatic Extract Switch config */}
              <div className="flex items-center justify-between bg-slate-950/40 border border-slate-900 px-3 py-2 rounded-lg">
                <span className="text-[11px] text-slate-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                  Tự động lưu tên, ngôi ba và xưng hô tìm được
                </span>
                <label className="relative inline-flex items-center cursor-pointer select-none">
                  <input
                    type="checkbox"
                    aria-label="Tự động lưu tên, ngôi ba và xưng hô"
                    checked={autoSaveDetectedCharacters}
                    onChange={(e) => setAutoSaveDetectedCharacters(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-slate-400 after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3.5 after:transition-all peer-checked:bg-purple-600 peer-checked:after:bg-white animate-pulse"></div>
                </label>
              </div>

              {/* Add character name inline form */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-slate-900/40 rounded-xl border border-slate-800/60">
                <div className="sm:col-span-12 md:col-span-3 space-y-1">
                  <span className="text-[10px] text-slate-400 font-medium block">Từ / Tên gốc:</span>
                  <input
                    type="text"
                    placeholder="Ví dụ: 陆沉"
                    value={newOriginalName}
                    onChange={(e) => setNewOriginalName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700/85 focus:border-purple-500 rounded px-2.5 py-1.5 text-xs text-slate-200 outline-none transition-colors"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCharacterName();
                      }
                    }}
                  />
                </div>

                <div className="sm:col-span-12 md:col-span-3 space-y-1">
                  <span className="text-[10px] text-slate-400 font-medium block">Tên dịch:</span>
                  <input
                    type="text"
                    placeholder="Ví dụ: Lục Trầm"
                    value={newMappedName}
                    onChange={(e) => setNewMappedName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700/85 focus:border-purple-500 rounded px-2.5 py-1.5 text-xs text-slate-200 outline-none transition-colors"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCharacterName();
                      }
                    }}
                  />
                </div>

                <div className="sm:col-span-12 md:col-span-4 space-y-1">
                  <span className="text-[10px] text-slate-400 font-medium block">Vai trò (Role):</span>
                  <input
                    type="text"
                    placeholder="Ví dụ: Nam chính, Sếp..."
                    value={newRoleName}
                    onChange={(e) => setNewRoleName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700/85 focus:border-purple-500 rounded px-2.5 py-1.5 text-xs text-slate-200 outline-none transition-colors"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCharacterName();
                      }
                    }}
                  />
                </div>

                <div className="sm:col-span-12 md:col-span-10">
                  <CharacterReferenceFields aliases={newAliases} setAliases={setNewAliases} thirdPerson={newThirdPerson} setThirdPerson={setNewThirdPerson} />
                </div>
                <div className="sm:col-span-12 md:col-span-2 flex items-end">
                  <button
                    type="button"
                    onClick={handleAddCharacterName}
                    disabled={!newOriginalName.trim() || !newMappedName.trim()}
                    className="w-full flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 disabled:cursor-not-allowed text-white rounded py-2 text-xs font-bold transition-all cursor-pointer shadow-lg shadow-emerald-950/10"
                  >
                    <Plus className="w-3.5 h-3.5" /> Lưu
                  </button>
                </div>
              </div>

              {characterError && (
                <div className="p-2.5 bg-amber-950/30 border border-amber-900/50 rounded-lg text-amber-300 text-xs flex items-center gap-2 animate-fadeIn" id="character-duplicate-error">
                  <span className="shrink-0 flex h-2 w-2 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                  </span>
                  <span>{characterError}</span>
                </div>
              )}

              {/* Merge Suggestions */}
              <CharacterMergeSuggestions
                characterNames={characterNames}
                onMerge={handleMergeCharacter}
                onMergeAll={handleMergeAllCharacters}
                onUndo={handleUndoCharacterMerge}
                canUndo={characterMergeHistory.length > 0}
                lastMergeDesc={characterMergeHistory.length > 0 ? characterMergeHistory[characterMergeHistory.length - 1].description : null}
              />

              {/* Undo Bar */}
              {characterMergeHistory.length > 0 && (
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 p-2.5 bg-gradient-to-r from-amber-950/50 via-purple-950/40 to-slate-900/80 border border-amber-500/40 rounded-xl text-xs text-amber-200 animate-fadeIn shadow-lg">
                  <div className="flex items-center gap-2">
                    <div className="p-1 bg-amber-500/20 text-amber-300 rounded border border-amber-500/30">
                      <Undo2 className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-slate-200">
                      Vừa thực hiện: <strong className="text-amber-300">{characterMergeHistory[characterMergeHistory.length - 1].description}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleUndoCharacterMerge}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black rounded-lg transition-all cursor-pointer shadow-md active:scale-95 shrink-0"
                    title="Khôi phục danh sách nhân vật như trước khi hợp nhất"
                  >
                    <Undo2 className="w-3.5 h-3.5 text-slate-950 fill-current" />
                    <span>Hoàn Tác Hợp Nhất (Undo) ↺</span>
                  </button>
                </div>
              )}

              {/* Character names list */}
              {characterNames.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[280px] overflow-y-auto p-2.5 bg-slate-950/40 rounded-lg border border-slate-800/40">
                  {characterNames.map((item) => (
                    <div
                      key={item.original}
                      className={`p-3.5 rounded bg-slate-900/60 text-xs text-slate-300 hover:border-slate-700/60 transition-all ${
                        editingOriginal === item.original
                          ? "col-span-1 md:col-span-2 bg-slate-950/90 border-2 border-purple-500/90 shadow-2xl shadow-purple-950/40 ring-2 ring-purple-600/30"
                          : "border border-slate-800/80"
                      }`}
                    >
                      {editingOriginal === item.original ? (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono text-purple-300 bg-purple-950/80 border border-purple-950 px-2 py-0.5 rounded font-bold">
                                Tên gốc: {item.original}
                              </span>
                              <span className="text-[10px] text-slate-400 italic">➔ Đang tinh chỉnh vai trò & bản dịch</span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
                                <span>Tên dịch mới:</span>
                                <span className="text-rose-400 font-bold">*</span>
                              </label>
                              <input
                                type="text"
                                value={editMappedName}
                                onChange={(e) => setEditMappedName(e.target.value)}
                                className="w-full bg-slate-900 border border-slate-700/80 hover:border-purple-500 text-slate-100 text-xs rounded-lg px-3 py-2 outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all font-semibold font-mono"
                                placeholder="Tên tương ứng khi dịch Việt hóa..."
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-300">Vai trò / Chức danh:</label>
                              <input
                                type="text"
                                value={editRoleName}
                                onChange={(e) => setEditRoleName(e.target.value)}
                                className="w-full bg-slate-900 border border-slate-700/80 hover:border-purple-500 text-slate-100 text-xs rounded-lg px-3 py-2 outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition-all"
                                placeholder="Ví dụ: Nam chính, Sếp..."
                              />
                            </div>
                          </div>

                          <CharacterReferenceFields aliases={editAliases} setAliases={setEditAliases} thirdPerson={editThirdPerson} setThirdPerson={setEditThirdPerson} />

                          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-850">
                            <button
                              type="button"
                              onClick={handleCancelEditCharacter}
                              className="flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700/40 text-slate-300 text-xs font-semibold cursor-pointer transition-colors active:scale-95"
                            >
                              <X className="w-3.5 h-3.5" /> Hủy bỏ
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditCharacter(item.original)}
                              disabled={!editMappedName.trim()}
                              className="flex items-center justify-center gap-1 px-4 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer transition-all shadow-md shadow-purple-950/40 active:scale-95"
                            >
                              <Check className="w-3.5 h-3.5" /> Lưu Thay Đổi
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between h-full">
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-purple-300 text-[10px] bg-purple-950/40 px-1.5 py-0.5 rounded border border-purple-900/30 font-semibold">{item.original}</span>
                              <span className="text-slate-500 font-extrabold">➔</span>
                              <span className="font-bold text-white bg-slate-950 px-2 py-0.5 rounded border border-slate-800">{item.mapped}</span>
                            </div>
                            {item.role && item.role !== "Chưa rõ" && (
                              <span className="text-[10px] text-emerald-400 font-medium">🎭 Vai trò: <span className="text-slate-350">{sanitizeVietnameseNote(item.role) || item.role}</span></span>
                            )}
                            {!!item.aliases?.length && <span className="text-slate-300">Tên khác · {item.aliases.join(", ")}</span>}
                            {item.thirdPerson && <span className="text-emerald-300">Ngôi ba · {item.thirdPerson}</span>}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEditCharacter(item)}
                              className="text-slate-400 hover:text-purple-400 p-1.5 rounded hover:bg-slate-950/80 transition-all cursor-pointer"
                              title="Sửa tên, vai trò và cách gọi"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveCharacterName(item.original)}
                              className="text-slate-400 hover:text-rose-400 p-1.5 rounded hover:bg-slate-950/80 transition-all cursor-pointer"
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
                <p className="text-[10px] text-slate-500 italic text-center py-2 bg-slate-950/10 border border-slate-900 rounded">
                  Chưa có tên trong bộ nhớ truyện này. Điền form bên trên để AI luôn dịch chính xác đồng bộ.
                </p>
              )}

              {/* Newly detected characters */}
              {detectedCharacters.length > 0 && (
                <div className="p-3 bg-indigo-950/20 border border-indigo-900/50 rounded-xl space-y-2 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-indigo-300 font-bold uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      Nhân vật phát hiện trong truyện:
                    </span>
                    {!autoSaveDetectedCharacters && (
                      <button
                        type="button"
                        onClick={() => {
                          setCharacterNames(prev => mergeDetectedCharacters(prev, detectedCharacters));
                          setDetectedCharacters([]);
                        }}
                        className="text-[9px] bg-indigo-900/60 hover:bg-indigo-800 text-indigo-200 border border-indigo-700 px-2 py-0.5 rounded font-extrabold cursor-pointer transition-colors"
                      >
                        Thống nhất hết ✅
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {detectedCharacters.map((det) => {
                      const alreadySaved = mergeDetectedCharacters(characterNames, [det]) === characterNames;
                      const cleanDetRole = sanitizeVietnameseNote(det.role) || det.role;
                      return (
                        <div key={det.original} className="inline-flex items-center gap-1 bg-slate-950/80 border border-slate-850 rounded px-2 py-1 text-[11px]">
                          <span className="font-semibold text-slate-300">{det.original}</span>
                          <span className="text-slate-500">→</span>
                          <span className="font-bold text-slate-100">{det.mapped}</span>
                          {cleanDetRole && (
                            <span className="text-[9px] text-indigo-400 bg-indigo-950/50 px-1 rounded">({cleanDetRole})</span>
                          )}
                          {det.thirdPerson && <span className="text-emerald-300">Ngôi ba · {det.thirdPerson}</span>}
                          {!!det.aliases?.length && <span className="text-slate-300">{det.aliases.join(", ")}</span>}
                          {!alreadySaved && (
                            <button
                              type="button"
                              onClick={() => {
                                setCharacterNames(prev => mergeDetectedCharacters(prev, [det]));
                              }}
                              className="ml-1 text-emerald-400 hover:text-emerald-300 font-extrabold cursor-pointer"
                              title="Lưu nhanh"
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
            </div>
          )}

          {/* TAB 2: HONORIFICS & KINSHIP TERMS MANAGEMENT */}
          {activeCategoryTab === "honorifics" && (
            <div className="space-y-3 animate-fadeIn">
              <div className="bg-slate-950/60 p-3 rounded-xl border border-amber-900/40 space-y-1">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold text-amber-200">
                    Bảng Quy Chuẩn Xưng Hô & Danh Xưng Ngôi 3
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Lưu các từ xưng hô gia đình, thân tộc, kính ngữ hoặc danh xưng ngôi 3 (ví dụ: chú, thím, bác, cô, tiểu thư, thiếu gia, lão gia, phu nhân, tiên sinh, nhị thúc...). AI sẽ áp dụng nhất quán khi dịch mà <strong>không lưu lẫn lộn vào danh sách nhân vật</strong>.
                </p>
              </div>

              {/* Add honorific term inline form */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-slate-900/40 rounded-xl border border-slate-800/60">
                <div className="sm:col-span-12 md:col-span-4 space-y-1">
                  <span className="text-[10px] text-slate-400 font-medium block">Từ / Danh xưng gốc:</span>
                  <input
                    type="text"
                    placeholder="Ví dụ: 叔叔, 小姐, 二叔"
                    value={newHonorificOriginal}
                    onChange={(e) => setNewHonorificOriginal(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700/85 focus:border-amber-500 rounded px-2.5 py-1.5 text-xs text-slate-200 outline-none transition-colors"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddHonorificTerm();
                      }
                    }}
                  />
                </div>

                <div className="sm:col-span-12 md:col-span-4 space-y-1">
                  <span className="text-[10px] text-slate-400 font-medium block">Cách dịch / xưng hô tiếng Việt:</span>
                  <input
                    type="text"
                    placeholder="Ví dụ: chú, tiểu thư, nhị thúc"
                    value={newHonorificMapped}
                    onChange={(e) => setNewHonorificMapped(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700/85 focus:border-amber-500 rounded px-2.5 py-1.5 text-xs text-slate-200 outline-none transition-colors"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddHonorificTerm();
                      }
                    }}
                  />
                </div>

                <div className="sm:col-span-12 md:col-span-2 space-y-1">
                  <span className="text-[10px] text-slate-400 font-medium block">Phân loại:</span>
                  <select
                    value={newHonorificType}
                    onChange={(e) => setNewHonorificType(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 text-slate-300 text-xs rounded px-2 py-1.5 outline-none focus:border-amber-500"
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
                    className="w-full flex items-center justify-center gap-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-30 disabled:cursor-not-allowed text-slate-950 rounded py-2 text-xs font-black transition-all cursor-pointer shadow-lg shadow-amber-950/20 active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" /> Lưu danh xưng
                  </button>
                </div>
              </div>

              {/* Detected Honorifics from API */}
              {detectedHonorifics && detectedHonorifics.length > 0 && (
                <div className="p-3 bg-amber-950/20 border border-amber-900/50 rounded-xl space-y-2 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-amber-300 font-bold uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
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
                      className="text-[9px] bg-amber-900/60 hover:bg-amber-800 text-amber-200 border border-amber-700 px-2 py-0.5 rounded font-extrabold cursor-pointer transition-colors"
                    >
                      Lưu tất cả vào danh xưng ✅
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {detectedHonorifics.map((det) => {
                      const alreadySaved = storyHonorifics.some(h => h.original.toLowerCase() === det.original.toLowerCase());
                      return (
                        <div key={det.original} className="inline-flex items-center gap-1 bg-slate-950/80 border border-slate-850 rounded px-2 py-1 text-[11px]">
                          <span className="font-semibold text-slate-300">{det.original}</span>
                          <span className="text-slate-500">→</span>
                          <span className="font-bold text-amber-200">{det.mapped}</span>
                          <span className="text-[9px] text-amber-400 bg-amber-950/50 px-1 rounded">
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
                              className="ml-1 text-emerald-400 hover:text-emerald-300 font-extrabold cursor-pointer"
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
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[280px] overflow-y-auto p-2.5 bg-slate-950/40 rounded-lg border border-slate-800/40">
                  {storyHonorifics.map((item) => (
                    <div
                      key={item.original}
                      className={`p-3.5 rounded bg-slate-900/60 text-xs text-slate-300 hover:border-slate-700/60 transition-all ${
                        editingHonorificOriginal === item.original
                          ? "col-span-1 md:col-span-2 bg-slate-950/90 border-2 border-amber-500/90 shadow-2xl ring-2 ring-amber-600/30"
                          : "border border-slate-800/80"
                      }`}
                    >
                      {editingHonorificOriginal === item.original ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                            <span className="text-xs font-mono text-amber-300 bg-amber-950/80 px-2 py-0.5 rounded font-bold">
                              Từ gốc: {item.original}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-300">Cách dịch / xưng hô:</label>
                              <input
                                type="text"
                                value={editHonorificMapped}
                                onChange={(e) => setEditHonorificMapped(e.target.value)}
                                className="w-full bg-slate-900 border border-slate-700 text-slate-100 text-xs rounded-lg px-3 py-1.5 outline-none focus:border-amber-500"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-300">Phân loại:</label>
                              <select
                                value={editHonorificType}
                                onChange={(e) => setEditHonorificType(e.target.value as any)}
                                className="w-full bg-slate-900 border border-slate-700 text-slate-100 text-xs rounded-lg px-2 py-1.5 outline-none focus:border-amber-500"
                              >
                                <option value="kinship">Thân tộc / Gia đình</option>
                                <option value="honorific">Kính ngữ / Chức danh</option>
                                <option value="third_person">Danh xưng ngôi 3</option>
                              </select>
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                            <button
                              type="button"
                              onClick={handleCancelEditHonorific}
                              className="flex items-center gap-1 px-3 py-1 bg-slate-800 text-slate-300 rounded text-xs"
                            >
                              <X className="w-3.5 h-3.5" /> Hủy
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditHonorific(item.original)}
                              className="flex items-center gap-1 px-3 py-1 bg-amber-500 text-slate-950 font-bold rounded text-xs"
                            >
                              <Check className="w-3.5 h-3.5" /> Lưu
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-amber-300 text-[10px] bg-amber-950/40 px-1.5 py-0.5 rounded border border-amber-900/30 font-semibold">
                                {item.original}
                              </span>
                              <span className="text-slate-500 font-extrabold">➔</span>
                              <span className="font-bold text-white bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                                {item.mapped}
                              </span>
                            </div>
                            <span className="text-[10px] text-amber-400/90 font-medium">
                              🏷️ {item.type === "kinship" ? "Thân tộc / Gia đình (chú, thím, bác...)" : item.type === "honorific" ? "Kính ngữ (tiểu thư, tiên sinh...)" : "Danh xưng ngôi 3 (hắn, ả, thiếu gia...)"}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartEditHonorific(item)}
                              className="text-slate-400 hover:text-amber-400 p-1.5 rounded hover:bg-slate-950 transition-all cursor-pointer"
                              title="Chỉnh sửa"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveHonorificTerm(item.original)}
                              className="text-slate-400 hover:text-rose-400 p-1.5 rounded hover:bg-slate-950 transition-all cursor-pointer"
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
                <p className="text-[10px] text-slate-500 italic text-center py-3 bg-slate-950/20 border border-slate-900 rounded-lg">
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
              onEditCharacter={(c) => {
                setActiveCategoryTab("characters");
                handleStartEditCharacter(c);
              }}
              onEditHonorific={(h) => {
                setActiveCategoryTab("honorifics");
                handleStartEditHonorific(h);
              }}
            />
          )}
        </div>
      </div>
        </div>}
      </details>
    </div>
  );
});

CharacterMemory.displayName = "CharacterMemory";
