import localforage from "localforage";
import { separateStoryItems } from "../translationMemory";
import { Story, CharacterName, sanitizeVietnameseNote, deduplicateRelationships, memoryKey, normalizeAliases, resolveRelationshipCharacters, mergeStoryTerms } from "../types";

// Configure localforage instance with IndexedDB primary driver
localforage.config({
  name: "VietTrendTranslateApp",
  storeName: "app_store",
  description: "Dung lượng lưu trữ IndexedDB không giới hạn cho nhân vật và tiểu thuyết"
});

export function normalizeStoryData(stories: Story[]): Story[] {
  if (!Array.isArray(stories)) return [];
  return stories.map((story) => {
    const characters = (story.characters || []).filter((character) => memoryKey(character?.original)).map((character) => ({
      ...character,
      aliases: normalizeAliases(character.aliases, character.original),
      thirdPerson: typeof character.thirdPerson === "string" ? character.thirdPerson.trim() || undefined : undefined
    }));
    const relationships = resolveRelationshipCharacters(story.characterRelationships || [], characters);
    return separateStoryItems({
      ...story, characters,
      name: typeof story.name === "string" && story.name.trim() ? story.name : "Truyện chưa đặt tên",
      characterRelationships: deduplicateRelationships(relationships).deduped,
      glossary: mergeStoryTerms([], Array.isArray(story.glossary) ? story.glossary : []),
      recentCharacters: Array.isArray(story.recentCharacters) ? [...new Set(story.recentCharacters.filter(memoryKey))].slice(0, 6) : []
    });
  });
}

export const DEFAULT_STORIES: Story[] = [
  {
    id: "story-1",
    name: "Bộ truyện mặc định 1",
    genre: "auto",
    pronoun: "auto",
    customPronoun: "",
    characters: [
      { original: "陆沉", mapped: "Lục Trầm", role: "Nam chính" },
      { original: "Charlie", mapped: "Sếp Charlie", role: "Trưởng phòng" },
      { original: "Xiao An", mapped: "Tiểu An", role: "Trợ lý" }
    ],
    characterRelationships: [
      {
        id: "rel-1",
        personA: "Lục Trầm",
        personB: "Sếp Charlie",
        aToB: "tôi - anh",
        bToA: "tôi - cậu",
        context: "Cấp dưới - Cấp trên",
        note: "Lục Trầm kính trọng Charlie nhưng giữ tự tôn",
        source: "manual"
      },
      {
        id: "rel-2",
        personA: "Lục Trầm",
        personB: "Tiểu An",
        aToB: "anh - em",
        bToA: "em - anh",
        context: "Tiền bối - Hậu bối",
        note: "Tiểu An là trợ lý mới",
        source: "manual"
      }
    ],
    storySummary: "Lục Trầm gia nhập tập đoàn tài chính dưới quyền của Sếp Charlie. Hai người ban đầu có những xung đột quan điểm nhưng dần thấu hiểu và cùng nhau giải quyết khủng hoảng.",
    storyLessons: [
      "Sự chân thành và thấu hiểu luôn là chiếc cầu nối vững chắc nhất để chuyển hóa mâu thuẫn thành sự tin cậy."
    ],
    lastLesson: "Sự chân thành và thấu hiểu luôn là chiếc cầu nối vững chắc nhất để chuyển hóa mâu thuẫn thành sự tin cậy.",
    translationCount: 1,
    autoUpdateMemory: true
  }
];

export async function loadStoriesFromStorage(): Promise<Story[]> {
  try {
    // 1. Try localforage (IndexedDB)
    const stored = await localforage.getItem<Story[]>("novelStories");
    if (stored && Array.isArray(stored) && stored.length > 0) {
      return normalizeStoryData(stored);
    }

    // 2. Migration fallback from legacy localStorage if first time upgrading
    const legacyStr = localStorage.getItem("novelStories");
    if (legacyStr) {
      try {
        const parsed = JSON.parse(legacyStr);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = normalizeStoryData(parsed);
          // Save to localforage for future usage
          await localforage.setItem("novelStories", normalized);
          return normalized;
        }
      } catch (e) {
        console.warn("Failed to parse legacy novelStories from localStorage", e);
      }
    }

    // 3. Fallback to legacy characterNames in localStorage if present
    const oldSavedNames = localStorage.getItem("characterNames");
    if (oldSavedNames) {
      try {
        const parsedChars: CharacterName[] = JSON.parse(oldSavedNames);
        const migrated: Story[] = [
          {
            id: "story-1",
            name: "Bộ truyện mặc định 1",
            genre: "auto",
            pronoun: "auto",
            customPronoun: "",
            characters: parsedChars.map(char => ({
              ...char,
              role: sanitizeVietnameseNote(char.role) || char.role || "Chưa rõ"
            }))
          }
        ];
        const normalized = normalizeStoryData(migrated);
        await localforage.setItem("novelStories", normalized);
        return normalized;
      } catch (e) {
        console.warn("Failed to parse old characterNames", e);
      }
    }

    // 4. Default initialization
    const normalizedDefault = normalizeStoryData(DEFAULT_STORIES);
    await localforage.setItem("novelStories", normalizedDefault);
    return normalizedDefault;
  } catch (error) {
    console.error("Lỗi khi tải danh sách truyện từ IndexedDB/localforage:", error);
    return normalizeStoryData(DEFAULT_STORIES);
  }
}

export async function saveStoriesToStorage(stories: Story[]): Promise<void> {
  await localforage.setItem("novelStories", stories);
}

export async function saveStoriesBackup(stories: Story[]): Promise<void> {
  await localforage.setItem("novelStories_backup", stories);
}

export async function loadActiveStoryIdFromStorage(): Promise<string> {
  try {
    const id = await localforage.getItem<string>("activeStoryId");
    if (id) return id;
    const legacy = localStorage.getItem("activeStoryId");
    return legacy || "story-1";
  } catch {
    return "story-1";
  }
}

export async function saveActiveStoryIdToStorage(id: string): Promise<void> {
  await localforage.setItem("activeStoryId", id);
  try {
    localStorage.setItem("activeStoryId", id);
  } catch {
    // IndexedDB already has the active profile.
  }
}

export async function getStoriesBackup(): Promise<Story[] | null> {
  try {
    const backup = await localforage.getItem<Story[]>("novelStories_backup");
    if (backup && Array.isArray(backup) && backup.length > 0) {
      return normalizeStoryData(backup);
    }
    const legacy = localStorage.getItem("novelStories_backup");
    if (legacy) {
      return normalizeStoryData(JSON.parse(legacy));
    }
  } catch (e) {
    console.warn("Could not retrieve backup:", e);
  }
  return null;
}
