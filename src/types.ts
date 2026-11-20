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
  aToB: string;    // A xưng hô với B (ví dụ: "tôi - cậu" hoặc "anh - em", "ta - ngươi")
  bToA?: string;   // B xưng hô ngược lại với A (ví dụ: "tôi - em" hoặc "tôi - anh")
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
  storyInsight?: string;
  plotSummaryUpdate?: string;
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

export interface Story {
  id: string;
  name: string;
  genre: "none" | "auto" | "modern" | "ancient" | "beast" | "abo" | "nien_dai";
  pronoun: string;
  customPronoun: string;
  characters: CharacterName[];
  honorificTerms?: HonorificTerm[];
  characterRelationships?: CharacterRelationship[]; // Ma trận xưng hô Excel A xưng với B, B xưng với A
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
  if (!term) return false;
  const clean = term.trim().toLowerCase().normalize("NFC").replace(/\s+/g, " ");
  if (KINSHIP_HONORIFIC_KEYWORDS.has(clean)) return true;
  // Kiểm tra trường hợp có tiền tố hoặc hậu tố xưng hô đơn thuần
  for (const kw of KINSHIP_HONORIFIC_KEYWORDS) {
    if (clean === kw) return true;
  }
  return false;
}

export function mergeDetectedHonorifics(
  existingTerms: HonorificTerm[] = [],
  detectedTerms: HonorificTerm[] = []
): HonorificTerm[] {
  if (!Array.isArray(detectedTerms) || detectedTerms.length === 0) {
    return existingTerms || [];
  }

  const normalize = (s: string) =>
    (s || "").trim().toLowerCase().normalize("NFC").replace(/\s+/g, " ");

  const result = [...(existingTerms || [])];

  for (const det of detectedTerms) {
    if (!det || !det.original || !det.original.trim()) continue;
    const normOrig = normalize(det.original);
    if (!normOrig) continue;

    const existingIdx = result.findIndex(
      (item) => normalize(item.original) === normOrig
    );

    if (existingIdx !== -1) {
      if (det.mapped && det.mapped.trim() && !result[existingIdx].mapped) {
        result[existingIdx] = {
          ...result[existingIdx],
          mapped: det.mapped.trim()
        };
      }
    } else {
      result.push({
        original: det.original.trim(),
        mapped: det.mapped?.trim() || det.original.trim(),
        type: det.type || "kinship",
        source: "auto"
      });
    }
  }

  return result;
}

export function mergeDetectedCharacters(
  existingCharacters: CharacterName[],
  detectedCharacters: CharacterName[]
): CharacterName[] {
  if (!Array.isArray(detectedCharacters) || detectedCharacters.length === 0) {
    return existingCharacters;
  }

  const normalize = (s: string) =>
    (s || "").trim().toLowerCase().normalize("NFC").replace(/\s+/g, " ");

  const result = [...existingCharacters];

  for (const det of detectedCharacters) {
    if (!det || !det.original || !det.original.trim()) continue;

    // Lọc bỏ tuyệt đối từ xưng hô, thân tộc hoặc danh xưng ngôi 3 khỏi danh sách tên nhân vật
    if (isKinshipOrHonorificTerm(det.original) || isKinshipOrHonorificTerm(det.mapped)) {
      continue;
    }

    const normDetOrig = normalize(det.original);
    if (!normDetOrig) continue;

    const existingIdx = result.findIndex(
      (item) => normalize(item.original) === normDetOrig
    );

    if (existingIdx !== -1) {
      const existing = result[existingIdx];
      const isMappedLocked = existing.mappedManuallyEdited === true;
      const isRoleLocked = existing.roleManuallyEdited === true;

      // 1. Mapped name updating rules
      let updatedMapped = cleanNameOrPronoun(existing.mapped);
      if (!isMappedLocked) {
        if (
          !existing.mapped ||
          existing.mapped.trim() === "" ||
          normalize(existing.mapped) === normalize(existing.original)
        ) {
          if (det.mapped && det.mapped.trim()) {
            updatedMapped = cleanNameOrPronoun(det.mapped.trim());
          }
        }
      }

      // 2. Role updating rules
      let updatedRole = sanitizeVietnameseNote(existing.role) || existing.role || "Chưa rõ";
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

      result[existingIdx] = {
        ...existing,
        mapped: updatedMapped,
        role: updatedRole,
      };
    } else {
      const newOrig = det.original.trim();
      const newMapped = cleanNameOrPronoun(det.mapped?.trim() || newOrig);
      const newRole = sanitizeVietnameseNote(det.role) || "Chưa rõ";

      result.push({
        original: newOrig,
        mapped: newMapped,
        role: newRole,
        source: "auto",
        manuallyEdited: false,
        mappedManuallyEdited: false,
        roleManuallyEdited: false,
      });
    }
  }

  return result;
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
  const a = cleanNameOrPronoun(personA).toLowerCase();
  const b = cleanNameOrPronoun(personB).toLowerCase();
  return a < b ? `${a}#_#${b}` : `${b}#_#${a}`;
}

// Hàm lọc trùng lặp và hợp nhất thông minh 2 chiều giữa danh sách các cặp quan hệ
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
    if (!item.personA?.trim() || !item.personB?.trim() || !item.aToB?.trim()) continue;
    const a = cleanNameOrPronoun(item.personA);
    const b = cleanNameOrPronoun(item.personB);
    const aToBClean = cleanNameOrPronoun(item.aToB);
    const bToAClean = item.bToA ? cleanNameOrPronoun(item.bToA) : undefined;
    const pairKey = getCanonicalPairKey(a, b);
    const cleanContext = sanitizeVietnameseNote(item.context);
    const cleanNote = sanitizeVietnameseNote(item.note);

    if (map.has(pairKey)) {
      mergedCount++;
      const existing = map.get(pairKey)!;
      const isSameDirection = existing.personA.trim().toLowerCase() === a.toLowerCase();

      if (isSameDirection) {
        // Cùng chiều A -> B: lấy thông tin đầy đủ nhất
        map.set(pairKey, {
          ...existing,
          personA: a,
          personB: b,
          aToB: aToBClean || existing.aToB,
          bToA: bToAClean || existing.bToA,
          context: cleanContext || existing.context,
          note: existing.note
            ? (cleanNote && !existing.note.includes(cleanNote) ? `${existing.note}; ${cleanNote}` : existing.note)
            : cleanNote
        });
      } else {
        // Ngược chiều: item có personA = B, personB = A
        // Nghĩa là: item.aToB chính là B xưng với A!
        // Còn item.bToA chính là A xưng với B!
        const unifiedBToA = existing.bToA || aToBClean;
        const unifiedAToB = existing.aToB || bToAClean;

        map.set(pairKey, {
          ...existing,
          aToB: unifiedAToB,
          bToA: unifiedBToA,
          context: cleanContext || existing.context,
          note: existing.note
            ? (cleanNote && !existing.note.includes(cleanNote) ? `${existing.note}; ${cleanNote}` : existing.note)
            : cleanNote
        });
      }
    } else {
      map.set(pairKey, {
        ...item,
        personA: a,
        personB: b,
        aToB: aToBClean,
        bToA: bToAClean,
        context: cleanContext || item.context,
        note: cleanNote || item.note
      });
    }
  }

  return { deduped: Array.from(map.values()), mergedCount };
}

// Hàm gộp các quan hệ xưng hô phát hiện tự động vào danh sách quan hệ hiện có (chống trùng lặp 2 chiều)
export function mergeDetectedRelationships(
  existing: CharacterRelationship[],
  detected: CharacterRelationship[]
): CharacterRelationship[] {
  if (!Array.isArray(detected) || detected.length === 0) return deduplicateRelationships(existing).deduped;
  const combined = [...existing, ...detected];
  return deduplicateRelationships(combined).deduped;
}

