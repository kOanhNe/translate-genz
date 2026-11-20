export type StyleType = "professional" | "office" | "daily" | "genz" | "genz_us" | "cheeky_serious";

export type TrendIntensity = "off" | "light" | "balanced" | "bold";

export type EmotionalIntensity = "neutral" | "moderate" | "intense" | "dramatic";

export interface TrendSource {
  title: string;
  url: string;
  platform?: string;
  publishedAt?: string;
}

export interface TrendItem {
  id: string;
  term: string;
  vietnameseMeaning: string;
  englishMeaning: string;
  origin: string;
  exampleProfessional: string;
  exampleGenz: string;
  translationToEnglish: string;

  category?: "slang" | "meme" | "quote" | "idiom" | "nien_dai";

  useWhen?: string[];
  avoidWhen?: string[];
  emotionTags?: string[];
  speechActs?: string[];

  intensity?: 1 | 2 | 3 | 4 | 5;
  emotionalIntensity?: 1 | 2 | 3 | 4 | 5;
  rewritePatterns?: string[];
  zhCue?: RegExp;
  periodSafe?: boolean;

  platforms?: string[];
  sources?: TrendSource[];
  sourceUrls?: string[];

  firstSeenAt?: string;
  lastSeenAt?: string;
  status?: "emerging" | "hot" | "stable" | "cooling" | "expired" | "active" | "fading" | "deprecated";

  confidence?: number;
  freshnessScore?: number;

  attributedPerson?: string;
  exactQuote?: string;
  quoteVerified?: boolean;
}

export type Trend = TrendItem;

export interface HonorificTerm {
  original: string;
  mapped: string;
  type?: "kinship" | "honorific" | "third_person";
  note?: string;
  source?: "auto" | "manual";
}

// Bảng quan hệ xưng hô song phương (Ma trận xưng hô A xưng với B, B xưng với A dạng bảng tính Excel)
export interface CharacterRelationship {
  id: string;
  personA: string; // Tên nhân vật A (ví dụ: Lục Trầm hoặc A)
  personB: string; // Tên nhân vật B (ví dụ: Charlie hoặc B)
  personAOriginal?: string;
  personBOriginal?: string;
  aToB: string;    // A xưng hô với B (ví dụ: "tôi - cậu" hoặc "anh - em", "ta - ngươi")
  bToA?: string;   // B xưng hô ngược lại với A (ví dụ: "tôi - em" hoặc "tôi - anh")
  reverseManuallyCleared?: boolean;
  context?: string; // Bối cảnh / Quan hệ (ví dụ: "Đồng nghiệp", "Bạn thân", "Cấp trên - cấp dưới", "Vợ chồng", "Kẻ thù")
  note?: string;   // Ghi chú thêm
  source?: "manual" | "auto";
}

export interface TranslateResponse {
  status: string;
  translatedText: string;
  explanation: string;
  detectedCharacters?: CharacterName[];
  detectedHonorifics?: HonorificTerm[];
  detectedRelationships?: CharacterRelationship[];
  detectedTerms?: StoryTerm[];
  recentCharacters?: string[];
  reviewStatus?: "checked" | "revised" | "incomplete";
  reviewChanges?: TranslationChange[];
  storyInsight?: string;
  plotSummaryUpdate?: string;
}

export interface TranslationChange {
  source: string;
  before: string;
  after: string;
}

export interface SlangWord {
  term: string;
  meaning: string;
}

export interface TrendifyResponse {
  status: string;
  resultText: string;
  slangUsed: SlangWord[];
}

export interface ExplainTrendResponse {
  status: string;
  data: {
    term: string;
    definition: string;
    origin: string;
    enProfessional: string;
    enSlang: string;
    exampleVn: string;
    exampleEn: string;
  };
}

export interface LiveTrendItem {
  id: string;
  term: string;
  type: "import" | "threads" | "tiktok" | "slang" | "meme";
  typeLabel: string;
  vietnameseMeaning: string;
  origin: string;
  contextOfUse: string;
  exampleSentence: string;
  sampleSourceText?: string;
  metaScore: number;
  freshnessTag: string;
  sources?: { title: string; url: string }[];
}

export interface LiveTrendsResponse {
  status: "success" | "error";
  lastUpdated: string;
  sourceType: "google_search" | "curated_fallback";
  total: number;
  trends: LiveTrendItem[];
  groundingSources?: { title: string; url: string }[];
  error?: string;
}

export type ContentSafetyMode = "faithful" | "advertiser_safe";

export const STORY_TERM_KINDS = {
  place: "Địa danh",
  school: "Trường học",
  scene: "Cảnh / sự kiện",
  organization: "Tổ chức",
  system: "Hệ thống / cấp bậc",
  item: "Vật phẩm / phần thưởng",
  other: "Thuật ngữ"
} as const;

export interface StoryTerm {
  original: string;
  mapped: string;
  kind: keyof typeof STORY_TERM_KINDS;
  note?: string;
  source?: "auto" | "manual";
}

export interface Story {
  id: string;
  name: string;
  genre: "none" | "auto" | "modern" | "ancient" | "beast" | "abo" | "nien_dai";
  pronoun: string;
  customPronoun: string;
  characters: CharacterName[];
  honorificTerms?: HonorificTerm[];
  characterRelationships?: CharacterRelationship[]; // Ma trận xưng hô Excel A xưng với B, B xưng với A
  glossary?: StoryTerm[];
  recentCharacters?: string[];
  storySummary?: string;
  storyLessons?: string[];
  lastLesson?: string;
  translationCount?: number;
  autoUpdateMemory?: boolean;
}

export interface ApiLog {
  id: string;
  timestamp: string;
  endpoint: string;
  status: number | string;
  message: string;
  type: "success" | "warn" | "error" | "info";
}

export interface TtsEmotionTag {
  tag: string;
  label: string;
  desc: string;
  icon: string;
  border: string;
}

export interface StoryNarrationPreset {
  label: string;
  text: string;
  icon: string;
  type: "intro" | "outro";
}

export interface CharacterName {
  original: string;
  mapped: string;
  role?: string;
  note?: string;
  aliases?: string[];
  thirdPerson?: string;
  aliasesManuallyEdited?: boolean;
  thirdPersonManuallyEdited?: boolean;
  source?: "auto" | "manual";
  manuallyEdited?: boolean;
  mappedManuallyEdited?: boolean;
  roleManuallyEdited?: boolean;
}

// Danh sách từ xưng hô, thân tộc, kính ngữ hoặc danh xưng ngôi thứ 3 (không phải tên riêng nhân vật)
export const KINSHIP_HONORIFIC_KEYWORDS = new Set([
  // Tiếng Việt
  "chú", "thím", "bác", "cô", "dì", "cậu", "mợ", "dượng",
  "tiểu thư", "thiếu gia", "lão gia", "phu nhân", "tiên sinh",
  "thúc thúc", "thẩm thẩm", "đại bá", "nhị thúc", "tam thúc", "tứ thúc",
  "huynh", "đệ", "tỷ", "muội", "cô nương", "công tử",
  "nha hoàn", "quản gia", "ông chủ", "bà chủ", "tài xế", "bác tài",
  "sư phụ", "đồ đệ", "sư huynh", "sư đệ", "sư tỷ", "sư muội",
  "đại ca", "nhị ca", "tam ca", "muội muội", "tỷ tỷ", "ca ca",
  "biểu ca", "biểu muội", "biểu tỷ", "biểu đệ", "anh họ", "chị họ", "em họ",
  "chị dâu", "anh rể", "em dâu", "em rể",
  "mẹ chồng", "bố chồng", "mẹ vợ", "bố vợ", "ông nội", "bà nội", "ông ngoại", "bà ngoại",
  "thái thái", "lão thái thái", "lão phu nhân",
  "vương gia", "vương phi", "thế tử", "quận chúa", "công chúa", "hoàng tử", "hoàng hậu", "hoàng thượng",
  "chú thím", "cô chú", "ông chú", "bà thím", "tiểu tử", "nha đầu", "tiểu quỷ",
  "tiểu từ tường", "tiểu từ tính", "tiểu thư tính", "giống cái nhỏ", "bé giống cái", "giống cái", "giống đực", "thư tính", "hùng tính", "thư thú", "hùng thú",

  // Tiếng Trung
  "叔叔", "婶婶", "伯伯", "大伯", "二叔", "三叔", "姑姑", "舅舅", "舅妈", "姨", "姨妈",
  "小姐", "少爷", "老爷", "夫人", "先生", "太太", "老太太", "老夫人",
  "姑娘", "公子", "丫鬟", "管家", "老板", "老板娘",
  "师傅", "师父", "徒弟", "师兄", "师弟", "师姐", "师妹",
  "大哥", "二哥", "三哥", "弟弟", "妹妹", "姐姐", "哥哥",
  "表哥", "表姐", "表弟", "表妹", "堂哥", "堂姐", "堂弟", "堂妹",
  "王爷", "王妃", "世子", "郡主", "公主", "皇子", "皇后", "皇上", "司机",
  "小子", "丫头", "小雌性", "雌性", "雄性", "雌兽", "雄兽", "雄崽", "雌崽"
]);

export function isKinshipOrHonorificTerm(term: string): boolean {
  return KINSHIP_HONORIFIC_KEYWORDS.has(memoryKey(term));
}

export function memoryKey(value: string | undefined): string {
  return typeof value === "string" ? value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ") : "";
}

export function mergeStoryTerms(existing: StoryTerm[], incoming: StoryTerm[]): StoryTerm[] {
  const terms = new Map<string, StoryTerm>();
  for (const entry of [...existing, ...incoming]) {
    const key = memoryKey(entry?.original);
    if (!key || isBarePronoun(entry.original) || !memoryKey(entry.mapped)) continue;
    const saved = terms.get(key);
    if (saved && (saved.source !== "auto" || entry.source === "auto")) continue;
    terms.set(key, {
      ...entry,
      original: entry.original.trim(),
      mapped: entry.mapped.trim(),
      kind: Object.hasOwn(STORY_TERM_KINDS, entry.kind) ? entry.kind : "other",
      note: typeof entry.note === "string" ? entry.note.trim() || undefined : undefined
    });
  }
  const result = [...terms.values()];
  return result.length === existing.length && result.every((term, index) => {
    const prior = existing[index];
    return term.original === prior.original && term.mapped === prior.mapped && term.kind === prior.kind &&
      term.note === prior.note && term.source === prior.source;
  }) ? existing : result;
}

const BARE_PRONOUNS = new Set([
  "我", "你", "您", "他", "她", "它", "咱", "俺", "本人", "自己", "大家", "对方", "對方",
  "我们", "我們", "你们", "你們", "他们", "他們", "她们", "她們", "它们", "它們",
  "tôi", "tui", "tớ", "mình", "cậu", "bạn", "ta", "ngươi", "anh", "chị", "em", "chàng", "nàng",
  "hắn", "nó", "cô ấy", "anh ấy", "cậu ấy", "chàng ấy", "nàng ấy", "ả", "ả ta", "hắn ta", "họ"
]);

export function isBarePronoun(value: string): boolean {
  return BARE_PRONOUNS.has(memoryKey(value));
}

export function normalizeAliases(values: string[] | undefined, original: string): string[] {
  const used = new Set([memoryKey(original)]);
  const aliases: string[] = [];
  for (const value of Array.isArray(values) ? values : []) {
    const key = memoryKey(value);
    if (!key || used.has(key) || isBarePronoun(value) || isKinshipOrHonorificTerm(value)) continue;
    used.add(key);
    aliases.push(value.trim());
  }
  return aliases;
}

export function resolveCharacter(characters: CharacterName[], label: string): CharacterName | undefined {
  const key = memoryKey(label);
  if (!key) return;
  const exact = characters.filter((character) => memoryKey(character?.original) === key);
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  const matches = characters.filter((character) =>
    memoryKey(character?.mapped) === key || (Array.isArray(character?.aliases) &&
      character.aliases.some((alias) => memoryKey(alias) === key))
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function mergeDetectedHonorifics(
  existingTerms: HonorificTerm[] = [],
  detectedTerms: HonorificTerm[] = []
): HonorificTerm[] {
  if (!Array.isArray(detectedTerms) || detectedTerms.length === 0) {
    return existingTerms || [];
  }

  const result = [...(existingTerms || [])];

  for (const det of detectedTerms) {
    const normOrig = memoryKey(det?.original);
    if (!normOrig || isBarePronoun(det.original) || !memoryKey(det.mapped)) continue;

    const existingIdx = result.findIndex(
      (item) => memoryKey(item.original) === normOrig
    );

    if (existingIdx !== -1) {
      if (!result[existingIdx].mapped && result[existingIdx].source !== "manual") {
        result[existingIdx] = {
          ...result[existingIdx],
          mapped: det.mapped.trim()
        };
      }
    } else {
      result.push({
        original: det.original.trim(),
        mapped: det.mapped.trim(),
        type: det.type || "kinship",
        source: "auto"
      });
    }
  }

  return result.length === existingTerms.length && result.every((term, index) => term === existingTerms[index])
    ? existingTerms : result;
}

export function mergeDetectedCharacters(
  existingCharacters: CharacterName[],
  detectedCharacters: CharacterName[]
): CharacterName[] {
  if (!Array.isArray(detectedCharacters) || detectedCharacters.length === 0) {
    return existingCharacters;
  }

  const result = [...existingCharacters];

  for (const det of detectedCharacters) {
    const key = memoryKey(det?.original);
    if (!key || isBarePronoun(det.original) || isKinshipOrHonorificTerm(det.original) ||
        isBarePronoun(det.mapped) || isKinshipOrHonorificTerm(det.mapped)) continue;
    const existing = result.find((item) => memoryKey(item.original) === key)
      || resolveCharacter(result, det.original);
    const aliases = normalizeAliases(det.aliases, existing?.original || det.original)
      .filter((alias) => !result.some((item) => item !== existing &&
        [item.original, item.mapped, ...(item.aliases || [])].some((name) => memoryKey(name) === memoryKey(alias))));
    const thirdPerson = typeof det.thirdPerson === "string" ? det.thirdPerson.trim() : "";

    if (existing) {
      const existingIdx = result.indexOf(existing);
      const isMappedLocked = existing.mappedManuallyEdited === true || existing.source === "manual";
      const isRoleLocked = existing.roleManuallyEdited === true;

      let updatedMapped = existing.mapped;
      if (!isMappedLocked) {
        if (
          !existing.mapped ||
          existing.mapped.trim() === "" ||
          memoryKey(existing.mapped) === memoryKey(existing.original)
        ) {
          if (det.mapped && det.mapped.trim()) {
            updatedMapped = det.mapped.trim();
          }
        }
      }

      let updatedRole = existing.role;
      if (!isRoleLocked) {
        const existingRoleTrim = (existing.role || "").trim();
        const detectedRoleClean = sanitizeVietnameseNote(det.role);

        const isExistingRoleUnclear =
          !existingRoleTrim ||
          existingRoleTrim === "Chưa rõ" ||
          existingRoleTrim.toLowerCase() === "unknown";
        const isDetectedRoleSpecific =
          detectedRoleClean &&
          detectedRoleClean !== "Chưa rõ" &&
          detectedRoleClean.toLowerCase() !== "unknown";

        if (isExistingRoleUnclear && isDetectedRoleSpecific) {
          updatedRole = detectedRoleClean;
        }
      }

      const updatedAliases = !existing.aliasesManuallyEdited && aliases.length
        ? normalizeAliases([...(existing.aliases || []), ...aliases], existing.original) : existing.aliases;
      const updatedThirdPerson = existing.thirdPersonManuallyEdited ? existing.thirdPerson : existing.thirdPerson || thirdPerson || undefined;
      if (existing.mapped === updatedMapped && existing.role === updatedRole && existing.thirdPerson === updatedThirdPerson &&
          (updatedAliases?.length || 0) === (existing.aliases?.length || 0)) continue;
      result[existingIdx] = {
        ...existing,
        mapped: updatedMapped,
        role: updatedRole,
        aliases: updatedAliases,
        thirdPerson: updatedThirdPerson
      };
    } else {
      const newOrig = det.original.trim();
      const newMapped = det.mapped?.trim() || newOrig;
      const newRole = sanitizeVietnameseNote(det.role) || "Chưa rõ";

      result.push({
        original: newOrig,
        mapped: newMapped,
        role: newRole,
        aliases: aliases.length ? aliases : undefined,
        thirdPerson: thirdPerson || undefined,
        source: "auto",
        manuallyEdited: false,
        mappedManuallyEdited: false,
        roleManuallyEdited: false,
      });
    }
  }

  return result.length === existingCharacters.length && result.every((item, index) => item === existingCharacters[index])
    ? existingCharacters : result;
}

// Hàm chuẩn hóa và chuyển đổi các từ ghi chú / vai trò / bối cảnh tiếng Anh sang Tiếng Việt chuẩn
export function sanitizeVietnameseNote(text: string | undefined): string {
  if (!text) return "";
  let s = text.trim();
  if (!s || s === "--") return "";

  // Bảng từ điển chuyển đổi các vai trò / quan hệ hay bị xuất hiện bằng tiếng Anh
  const dict: [RegExp, string][] = [
    [/\b(main protagonist|male protagonist|male lead)\b/gi, "Nam chính"],
    [/\b(female protagonist|female lead)\b/gi, "Nữ chính"],
    [/\b(protagonist|main character)\b/gi, "Nhân vật chính"],
    [/\b(antagonist|villain)\b/gi, "Phản diện"],
    [/\b(supporting character|supporting role|supporting)\b/gi, "Nhân vật phụ"],
    [/\b(best friend|close friend)\b/gi, "Bạn thân"],
    [/\b(friends?|friendship)\b/gi, "Bạn bè"],
    [/\b(companion|ally|comrade)\b/gi, "Đồng hành"],
    [/\b(colleagues?|coworkers?)\b/gi, "Đồng nghiệp"],
    [/\b(husband and wife|husband & wife|spouses?|married couple)\b/gi, "Vợ chồng/Bạn lữ"],
    [/\b(husband)\b/gi, "Chồng"],
    [/\b(wife)\b/gi, "Vợ"],
    [/\b(lovers?|sweetheart|dating)\b/gi, "Người yêu/Bạn lữ"],
    [/\b(mother and son|mother-son)\b/gi, "Mẹ con"],
    [/\b(father and son|father-son)\b/gi, "Cha con"],
    [/\b(mother and daughter|mother-daughter)\b/gi, "Mẹ con"],
    [/\b(father and daughter|father-daughter)\b/gi, "Cha con"],
    [/\b(parents?)\b/gi, "Cha mẹ"],
    [/\b(mother|mom)\b/gi, "Mẹ"],
    [/\b(father|dad)\b/gi, "Cha"],
    [/\b(son)\b/gi, "Con trai"],
    [/\b(daughter)\b/gi, "Con gái"],
    [/\b(child|baby|kid)\b/gi, "Con/Bé"],
    [/\b(siblings?|brothers? and sisters?)\b/gi, "Anh chị em"],
    [/\b(brothers?)\b/gi, "Huynh đệ/Anh em"],
    [/\b(sisters?)\b/gi, "Tỷ muội/Chị em"],
    [/\b(assistants?)\b/gi, "Trợ lý"],
    [/\b(managers?|supervisors?|boss)\b/gi, "Cấp trên/Quản lý"],
    [/\b(subordinates?|employees?)\b/gi, "Cấp dưới/Nhân viên"],
    [/\b(doctors?|physician)\b/gi, "Bác sĩ"],
    [/\b(masters?)\b/gi, "Sư phụ/Thiếu gia"],
    [/\b(servants?|maids?)\b/gi, "Người hầu/Nha hoàn"],
    [/\b(bodyguards?)\b/gi, "Vệ sĩ"],
    [/\b(teachers?|professors?)\b/gi, "Thầy cô giáo"],
    [/\b(students?)\b/gi, "Học sinh/Đồ đệ"],
    [/\b(passers?by|extras?)\b/gi, "Người qua đường"],
    [/\b(family|relatives?)\b/gi, "Gia đình/Người thân"],
    [/\b(partner)\b/gi, "Bạn lữ/Đối tác"],
    [/\b(enemies|enemy|rivals?)\b/gi, "Kẻ thù/Đối thủ"],
    [/\b(unknown|unclear)\b/gi, "Chưa rõ"],
    [/(?<!\p{L})(bé đực|be duc|con đực nhỏ)(?!\p{L})/giu, "Đệ đệ"],
    [/\b(younger brother|little brother|young brother)\b/gi, "Đệ đệ"],
    [/\b(older brother|elder brother|big brother)\b/gi, "Huynh trưởng/Ca ca"],
    [/\b(younger sister|little sister)\b/gi, "Muội muội"],
    [/\b(older sister|elder sister|big sister)\b/gi, "Tỷ tỷ"],
  ];

  for (const [pattern, replacement] of dict) {
    s = s.replace(pattern, replacement);
  }

  // Triệt để loại bỏ cụm từ 'bé đực' phản cảm, thay thế thành 'đệ đệ' chuẩn xác
  s = s.replace(/(?<!\p{L})bé đực(?!\p{L})/giu, "đệ đệ");
  s = s.replace(/(?<!\p{L})Bé đực(?!\p{L})/gu, "Đệ đệ");
  s = s.replace(/(?<!\p{L})BÉ ĐỰC(?!\p{L})/gu, "ĐỆ ĐỆ");

  // Quy định bắt buộc: 'Tiểu Từ Tường' hay 'tiểu từ tính' đều phải dịch là 'giống cái nhỏ'
  s = s.replace(/(?<!\p{L})tiểu từ tường(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu từ tường(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Từ Tường(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU TỪ TƯỜNG(?!\p{L})/gu, "GIỐNG CÁI NHỎ");

  s = s.replace(/(?<!\p{L})tiểu từ tính(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu từ tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Từ Tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU TỪ TÍNH(?!\p{L})/gu, "GIỐNG CÁI NHỎ");

  s = s.replace(/(?<!\p{L})tiểu thư tính(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu thư tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Thư Tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU THƯ TÍNH(?!\p{L})/gu, "GIỐNG CÁI NHỎ");

  return s.trim();
}

// Hàm chuẩn hóa chuỗi tên nhân vật / đại từ xưng hô, tự động đổi 'bé đực' -> 'đệ đệ' & 'tiểu từ tường'/'tiểu từ tính' -> 'giống cái nhỏ'
export function cleanNameOrPronoun(text: string | undefined): string {
  if (!text) return "";
  let s = text.trim();
  s = s.replace(/(?<!\p{L})bé đực(?!\p{L})/giu, "đệ đệ");
  s = s.replace(/(?<!\p{L})Bé đực(?!\p{L})/gu, "Đệ đệ");
  s = s.replace(/(?<!\p{L})BÉ ĐỰC(?!\p{L})/gu, "ĐỆ ĐỆ");

  // Chuẩn hóa 'tiểu từ tường' / 'tiểu từ tính' / 'tiểu thư tính' -> 'giống cái nhỏ'
  s = s.replace(/(?<!\p{L})tiểu từ tường(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu từ tường(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Từ Tường(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU TỪ TƯỜNG(?!\p{L})/gu, "GIỐNG CÁI NHỎ");

  s = s.replace(/(?<!\p{L})tiểu từ tính(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu từ tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Từ Tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU TỪ TÍNH(?!\p{L})/gu, "GIỐNG CÁI NHỎ");

  s = s.replace(/(?<!\p{L})tiểu thư tính(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu thư tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Thư Tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU THƯ TÍNH(?!\p{L})/gu, "GIỐNG CÁI NHỎ");
  return s;
}

// Tạo khóa chuẩn hóa 2 chiều không phân biệt thứ tự (A ↔ B)
export function getCanonicalPairKey(personA: string, personB: string): string {
  const a = memoryKey(personA);
  const b = memoryKey(personB);
  return JSON.stringify(a < b ? [a, b] : [b, a]);
}

export function resolveRelationshipCharacters(
  relationships: CharacterRelationship[],
  characters: CharacterName[]
): CharacterRelationship[] {
  return relationships.filter((relationship) => memoryKey(relationship?.personA) && memoryKey(relationship?.personB)).map((relationship) => {
    const a = resolveCharacter(characters, relationship.personAOriginal || relationship.personA);
    const b = resolveCharacter(characters, relationship.personBOriginal || relationship.personB);
    return {
      ...relationship,
      personA: a?.mapped || relationship.personA,
      personB: b?.mapped || relationship.personB,
      personAOriginal: a?.original || relationship.personAOriginal,
      personBOriginal: b?.original || relationship.personBOriginal
    };
  });
}

export function deduplicateRelationships(list: CharacterRelationship[]): {
  deduped: CharacterRelationship[];
  mergedCount: number;
} {
  if (!Array.isArray(list) || list.length === 0) {
    return { deduped: [], mergedCount: 0 };
  }

  const map = new Map<string, CharacterRelationship>();
  let mergedCount = 0;

  for (const item of list) {
    if (!memoryKey(item?.personA) || !memoryKey(item?.personB) || !memoryKey(item?.aToB)) continue;
    const a = item.personAOriginal || item.personA;
    const b = item.personBOriginal || item.personB;
    if (memoryKey(a) === memoryKey(b)) continue;

    const pairKey = getCanonicalPairKey(a, b);
    const current = {
      ...item,
      personA: item.personA.trim(),
      personB: item.personB.trim(),
      aToB: item.aToB.trim(),
      bToA: item.bToA?.trim() || undefined,
      context: item.context?.trim() || undefined,
      note: item.note?.trim() || undefined
    };
    const existing = map.get(pairKey);
    if (!existing) {
      map.set(pairKey, current);
      continue;
    }

    mergedCount++;
    const preferred = existing.source === "auto" && current.source !== "auto" ? current : existing;
    const other = preferred === existing ? current : existing;
    const sameDirection = memoryKey(preferred.personAOriginal || preferred.personA) === memoryKey(other.personAOriginal || other.personA);
    const reverse = preferred.bToA || (preferred.reverseManuallyCleared ? undefined : sameDirection ? other.bToA : other.aToB);
    if (preferred.source !== "auto" && other.source === "auto") {
      map.set(pairKey, reverse === preferred.bToA ? preferred : { ...preferred, bToA: reverse });
    } else {
      map.set(pairKey, {
        ...preferred,
        bToA: reverse,
        context: preferred.context || other.context,
        note: preferred.note || other.note
      });
    }
  }

  return { deduped: Array.from(map.values()), mergedCount };
}

// Hàm gộp các quan hệ xưng hô phát hiện tự động vào danh sách quan hệ hiện có (chống trùng lặp 2 chiều)
export function mergeDetectedRelationships(
  existing: CharacterRelationship[],
  detected: CharacterRelationship[],
  characters: CharacterName[] = []
): CharacterRelationship[] {
  if (!detected?.length) return existing;
  const combined = resolveRelationshipCharacters([...existing, ...detected], characters);
  const { deduped } = deduplicateRelationships(combined);
  const keys = ["id", "personA", "personB", "personAOriginal", "personBOriginal", "aToB", "bToA", "reverseManuallyCleared", "context", "note", "source"] as const;
  return deduped.length === existing.length &&
    deduped.every((row, index) => keys.every((key) => row[key] === existing[index][key])) ? existing : deduped;
}

