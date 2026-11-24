import { type CharacterName, memoryKey } from "./types";
import type { CharacterMerge } from "./translationMemory";

export type DuplicateCategory = "exact" | "alias" | "mapped" | "nickname" | "title" | "similar";

export interface CharacterMergeSuggestion {
  charA: CharacterName;
  charB: CharacterName;
  reason: string;
  matchScore: number;
  category: DuplicateCategory;
}

export function stripPunctuationAndSpaces(s: string): string {
  return memoryKey(s).replace(/[^\p{L}\p{N}]/gu, "");
}

export function stripVietnameseDiacritics(s: string): string {
  return memoryKey(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

function levenshtein(a: string, b: string, maxDist = 2): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    let minimum = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(above + 1, row[j - 1] + 1, diagonal + Number(a[i - 1] !== b[j - 1]));
      diagonal = above;
      minimum = Math.min(minimum, row[j]);
    }
    if (minimum > maxDist) return maxDist + 1;
  }
  return row[b.length];
}

const HAN_ONLY = /^[\p{Script=Han}]+$/u;
const HAN_RANK_CHARS = new Set([..."一二三四五六七八九十大小男女老"]);
const COMPOUND_SURNAMES = new Set([
  "欧阳", "歐陽", "司马", "司馬", "上官", "诸葛", "諸葛", "东方", "東方",
  "南宫", "南宮", "西门", "西門", "独孤", "獨孤", "慕容", "司徒", "皇甫",
  "轩辕", "軒轅", "令狐", "宇文", "长孙", "長孫", "夏侯", "公孙", "公孫", "尉迟", "尉遲"
]);

const ZH_TITLE_SUFFIX = /^([\p{Script=Han}]{1,4}?)(小姐|少爷|少爺|老爷|老爺|夫人|太太|先生|女士|哥哥|姐姐|弟弟|妹妹|师兄|師兄|师姐|師姐|师弟|師弟|师妹|師妹|师父|師父|师傅|師傅|师尊|師尊|老师|老師|医生|醫生|大夫|总裁|總裁|经理|經理|主任|队长|隊長|教授|校长|校長|大人|公子|姑娘|王爷|王爺|王妃|将军|將軍|统领|統領|长老|長老|宗主|掌门|掌門|殿下|皇子|公主|娘娘|贵妃|貴妃|同学|同學|学长|學長|学姐|學姐|老板|老闆|主子|前辈|前輩|总|總|少|哥|姐|弟|妹|叔|伯|姨|姑|爷|爺|奶)$/u;
const ZH_NICK_PREFIX = /^(?:阿|小|老)([\p{Script=Han}]{1,2})$/u;
const ZH_NICK_SUFFIX = /^([\p{Script=Han}]{1,2})(?:儿|兒|仔|宝|寶|酱|醬)$/u;
const ZH_REDUPLICATION = /^([\p{Script=Han}])\1$/u;

interface ParsedChineseName {
  raw: string;
  kind: "full" | "titled_full" | "titled_single" | "nickname";
  core: string;
  surname?: string;
  given?: string;
  lastChar?: string;
}

function parseChineseName(stripped: string): ParsedChineseName | null {
  if (!stripped || !HAN_ONLY.test(stripped)) return null;

  const dup = stripped.match(ZH_REDUPLICATION);
  if (dup) {
    return { raw: stripped, kind: "nickname", core: dup[1] };
  }

  const titled = stripped.match(ZH_TITLE_SUFFIX);
  if (titled && titled[1].length >= 1) {
    const base = titled[1];
    if (base.length === 1) {
      return { raw: stripped, kind: "titled_single", core: base };
    }
    return { raw: stripped, kind: "titled_full", core: base };
  }

  const pref = stripped.match(ZH_NICK_PREFIX);
  if (pref) {
    return { raw: stripped, kind: "nickname", core: pref[1] };
  }

  const suff = stripped.match(ZH_NICK_SUFFIX);
  if (suff) {
    return { raw: stripped, kind: "nickname", core: suff[1] };
  }

  if (stripped.length >= 2 && stripped.length <= 4) {
    const surnameLen = stripped.length === 4 && COMPOUND_SURNAMES.has(stripped.slice(0, 2)) ? 2 : 1;
    const surname = stripped.slice(0, surnameLen);
    const given = stripped.slice(surnameLen);
    return {
      raw: stripped,
      kind: "full",
      core: stripped,
      surname,
      given,
      lastChar: stripped.slice(-1)
    };
  }

  return null;
}

const VI_TITLE_PREFIX = /^(?:sếp|anh|chị|em|cô|chú|bác|ông|bà|dì|cậu|thầy|lão|tiểu|a|thiếu gia|tiểu thư|công tử|cô nương|tổng tài|giám đốc|chủ tịch|bác sĩ|giáo sư|sư huynh|sư tỷ|sư đệ|sư muội|sư phụ|sư tôn|vương gia|vương phi|hoàng tử|công chúa|tướng quân|đại nhân|trưởng lão|tộc trưởng|mr\.?|mrs\.?|ms\.?|miss|dr\.?|boss|sir|lady|lord)\s+/iu;
const VI_TITLE_SUFFIX = /\s+(?:tổng|thiếu|ca|tỷ|tỉ|muội|đệ|huynh|nhi|tiểu thư|thiếu gia|công tử|cô nương|phu nhân|lão gia|tiên sinh|đại nhân|sư huynh|sư tỷ|sư đệ|sư muội|sư phụ|sư tôn|bác sĩ|giáo sư|đại ca|lão bản|chủ tịch|giám đốc|tướng quân|vương gia|vương phi|quý phi|nương nương|điện hạ)$/iu;

interface ParsedVietnameseName {
  norm: string;
  noDiacritics: string;
  core: string;
  coreNoDiacritics: string;
  hadAffix: boolean;
  isReduplicated: boolean;
  tokens: string[];
  tokensNoDiacritics: string[];
}

function parseVietnameseName(mapped: string): ParsedVietnameseName {
  const norm = memoryKey(mapped).replace(/[.,!?;:()\[\]"'“”‘’]/g, " ").replace(/\s+/g, " ").trim();
  const noDiacritics = stripVietnameseDiacritics(norm);

  let core = norm;
  let hadAffix = false;
  let changed = true;
  while (changed) {
    changed = false;
    const withoutPrefix = core.replace(VI_TITLE_PREFIX, "").trim();
    if (withoutPrefix && withoutPrefix !== core) {
      core = withoutPrefix;
      hadAffix = true;
      changed = true;
    }
    const withoutSuffix = core.replace(VI_TITLE_SUFFIX, "").trim();
    if (withoutSuffix && withoutSuffix !== core) {
      core = withoutSuffix;
      hadAffix = true;
      changed = true;
    }
  }

  let isReduplicated = false;
  const coreTokens = core ? core.split(" ") : [];
  if (coreTokens.length === 2 && coreTokens[0] === coreTokens[1] && coreTokens[0].length >= 2) {
    core = coreTokens[0];
    hadAffix = true;
    isReduplicated = true;
  }

  const tokens = norm ? norm.split(" ") : [];
  const tokensNoDiacritics = noDiacritics ? noDiacritics.split(" ") : [];

  return {
    norm,
    noDiacritics,
    core,
    coreNoDiacritics: stripVietnameseDiacritics(core),
    hadAffix,
    isReduplicated,
    tokens,
    tokensNoDiacritics
  };
}

function differsOnlyByNumbersOrRank(a: string, b: string): boolean {
  if (/\d/.test(a) && /\d/.test(b)) {
    const stripA = a.replace(/\d+/g, "").trim();
    const stripB = b.replace(/\d+/g, "").trim();
    if (stripA === stripB && stripA.length > 0) return true;
  }
  if (HAN_ONLY.test(a) && HAN_ONLY.test(b) && a.length === b.length && a.length >= 2) {
    let diffs = 0;
    let rankDiff = false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        diffs++;
        if (HAN_RANK_CHARS.has(a[i]) && HAN_RANK_CHARS.has(b[i])) {
          rankDiff = true;
        }
      }
    }
    if (diffs === 1 && rankDiff) return true;
  }
  return false;
}

interface IndexedCharacter {
  person: CharacterName;
  original: string;
  mapped: string;
  strippedOriginal: string;
  aliases: Set<string>;
  strippedAliases: Set<string>;
  zh: ParsedChineseName | null;
  vi: ParsedVietnameseName;
}

function indexCharacter(person: CharacterName): IndexedCharacter {
  const original = memoryKey(person.original);
  const mapped = memoryKey(person.mapped);
  const strippedOriginal = stripPunctuationAndSpaces(person.original);
  const aliases = new Set((person.aliases || []).map(memoryKey).filter(Boolean));
  const strippedAliases = new Set((person.aliases || []).map(stripPunctuationAndSpaces).filter(Boolean));
  return {
    person,
    original,
    mapped,
    strippedOriginal,
    aliases,
    strippedAliases,
    zh: parseChineseName(strippedOriginal),
    vi: parseVietnameseName(person.mapped)
  };
}

function matchChinesePair(
  a: ParsedChineseName | null,
  b: ParsedChineseName | null,
  rawA: string,
  rawB: string
): { reason: string; score: number; category: DuplicateCategory } | null {
  if (!a || !b) return null;

  // Full name + title suffix (e.g. 林晚 ↔ 林晚小姐)
  if (a.kind === "titled_full" && a.core === b.raw) {
    return { reason: `Cùng tên gốc kèm chức danh ("${rawA}" ↔ "${rawB}")`, score: 94, category: "title" };
  }
  if (b.kind === "titled_full" && b.core === a.raw) {
    return { reason: `Cùng tên gốc kèm chức danh ("${rawA}" ↔ "${rawB}")`, score: 94, category: "title" };
  }
  if (a.kind === "titled_full" && b.kind === "titled_full" && a.core === b.core) {
    return { reason: `Cùng tên gốc với chức danh khác nhau ("${rawA}" ↔ "${rawB}")`, score: 93, category: "title" };
  }

  // One full name + one nickname or single-char title
  const pairs: [ParsedChineseName, ParsedChineseName][] = [[a, b], [b, a]];
  for (const [full, short] of pairs) {
    if (full.kind !== "full") continue;
    if (short.kind === "nickname") {
      if (short.core === full.given || short.core === full.lastChar) {
        return { reason: `Tên thân mật / gọi tắt trùng tên chính ("${rawA}" ↔ "${rawB}")`, score: 88, category: "nickname" };
      }
      if (short.core === full.surname) {
        return { reason: `Cách gọi thân mật theo họ ("${rawA}" ↔ "${rawB}")`, score: 83, category: "nickname" };
      }
    }
    if (short.kind === "titled_single") {
      if (short.core === full.given || short.core === full.lastChar) {
        return { reason: `Tên gọi kèm vai vế trùng tên chính ("${rawA}" ↔ "${rawB}")`, score: 87, category: "nickname" };
      }
      if (short.core === full.surname) {
        return { reason: `Họ kèm chức danh khớp với họ nhân vật ("${rawA}" ↔ "${rawB}")`, score: 82, category: "title" };
      }
    }
  }

  // Both are nickname / titled_single with the same core (e.g. 阿晚 ↔ 晚晚, 林小姐 ↔ 小林)
  if ((a.kind === "nickname" || a.kind === "titled_single") &&
      (b.kind === "nickname" || b.kind === "titled_single") &&
      a.core === b.core) {
    const isTitle = a.kind === "titled_single" || b.kind === "titled_single";
    return {
      reason: isTitle
        ? `Cùng gốc gọi tắt / chức danh ("${rawA}" ↔ "${rawB}")`
        : `Cùng tên gọi thân mật ("${rawA}" ↔ "${rawB}")`,
      score: isTitle ? 83 : 85,
      category: isTitle ? "title" : "nickname"
    };
  }

  return null;
}

function matchVietnamesePair(
  a: ParsedVietnameseName,
  b: ParsedVietnameseName,
  mappedA: string,
  mappedB: string
): { reason: string; score: number; category: DuplicateCategory } | null {
  if (!a.norm || !b.norm) return null;

  // Exact mapped name match
  if (a.norm === b.norm && a.norm.length > 1) {
    return { reason: `Trùng tên dịch ("${mappedA}") nhưng tên gốc viết khác nhau`, score: 92, category: "mapped" };
  }

  // Exact core match after stripping titles/affixes (e.g. "Sếp Charlie" ↔ "Charlie")
  if ((a.hadAffix || b.hadAffix) && a.core && a.core === b.core && a.core.length > 1) {
    return { reason: `Cùng tên dịch khi bỏ chức danh / tiền tố ("${mappedA}" ↔ "${mappedB}")`, score: 91, category: "title" };
  }

  // Diacritic-insensitive exact mapped match (e.g. "Lâm Vãn" ↔ "Lam Van")
  if (a.noDiacritics === b.noDiacritics && a.noDiacritics.length > 2) {
    return { reason: `Tên dịch giống nhau khi bỏ dấu ("${mappedA}" ↔ "${mappedB}")`, score: 90, category: "mapped" };
  }

  // Vietnamese nickname / surname+title match against a full multi-word name
  const pairs: [ParsedVietnameseName, ParsedVietnameseName][] = [[a, b], [b, a]];
  for (const [full, short] of pairs) {
    if (full.hadAffix || full.tokens.length < 2) continue;
    if (short.hadAffix && short.core && short.core.split(" ").length === 1 && short.core.length >= 2) {
      const fullLast = full.tokens[full.tokens.length - 1];
      const fullFirst = full.tokens[0];
      if (short.core === fullLast) {
        return { reason: `Tên gọi thân mật khớp tên dịch ("${mappedA}" ↔ "${mappedB}")`, score: 87, category: "nickname" };
      }
      if (short.core === fullFirst) {
        return { reason: `Họ kèm chức danh khớp tên dịch ("${mappedA}" ↔ "${mappedB}")`, score: 82, category: "title" };
      }
    }
  }

  // Multi-word Vietnamese mapped names with same surname and very close given name
  // Catches Simplified/Traditional or slight Hán-Việt spelling variations (e.g., "Lục Trầm" ↔ "Lục Thầm", "Trần Uyên" ↔ "Trần Nguyên")
  if (
    !a.hadAffix && !b.hadAffix &&
    a.tokens.length >= 2 && a.tokens.length === b.tokens.length &&
    a.tokensNoDiacritics[0] === b.tokensNoDiacritics[0] &&
    !differsOnlyByNumbersOrRank(a.norm, b.norm)
  ) {
    const restA = a.tokensNoDiacritics.slice(1).join(" ");
    const restB = b.tokensNoDiacritics.slice(1).join(" ");
    if (restA !== restB && restA.length >= 3 && restB.length >= 3) {
      const dist = levenshtein(restA, restB, 2);
      const maxLen = Math.max(restA.length, restB.length);
      if (dist === 1 || (maxLen >= 6 && dist === 2 && (restA.endsWith(restB) || restB.endsWith(restA)))) {
        return { reason: `Tên dịch gần giống nhau ("${mappedA}" ↔ "${mappedB}")`, score: 79, category: "mapped" };
      }
    }
  }

  return null;
}

export function detectMergeSuggestions(
  characterNames: CharacterName[],
  dismissed: ReadonlyMap<CharacterName, ReadonlySet<CharacterName>> = new Map()
): CharacterMergeSuggestion[] {
  const suggestions: CharacterMergeSuggestion[] = [];
  const len = characterNames.length;
  const indexed = characterNames.map(indexCharacter);

  for (let i = 0; i < len; i++) {
    for (let j = i + 1; j < len; j++) {
      const a = indexed[i];
      const b = indexed[j];
      const charA = a.person;
      const charB = b.person;

      if (!a.original || !b.original || dismissed.get(charA)?.has(charB) || dismissed.get(charB)?.has(charA)) continue;

      let best: { reason: string; score: number; category: DuplicateCategory } | null = null;
      const consider = (candidate: { reason: string; score: number; category: DuplicateCategory } | null) => {
        if (candidate && (!best || candidate.score > best.score)) {
          best = candidate;
        }
      };

      // 1. Exact normalized original match
      if (a.original === b.original) {
        consider({ reason: "Trùng tên gốc", score: 100, category: "exact" });
      }

      // 2. Alias matches (original in aliases, stripped original in stripped aliases, shared alias, mapped in aliases)
      if (!best) {
        if (a.aliases.has(b.original) || b.aliases.has(a.original) ||
            (b.strippedOriginal && a.strippedAliases.has(b.strippedOriginal)) ||
            (a.strippedOriginal && b.strippedAliases.has(a.strippedOriginal))) {
          consider({ reason: "Tên gốc đã được lưu làm biệt danh của nhân vật kia", score: 98, category: "alias" });
        } else if ([...a.aliases].some((alias) => b.aliases.has(alias))) {
          consider({ reason: "Hai nhân vật dùng chung một biệt danh", score: 96, category: "alias" });
        } else if ((b.mapped && a.aliases.has(b.mapped)) || (a.mapped && b.aliases.has(a.mapped)) ||
                   (a.original === b.mapped && a.original.length > 1) || (b.original === a.mapped && b.original.length > 1)) {
          consider({ reason: "Tên dịch trùng với tên gốc hoặc biệt danh của nhân vật kia", score: 96, category: "alias" });
        }
      }

      // 3. Stripped punctuation/spaces original match
      if (!best && a.strippedOriginal && a.strippedOriginal === b.strippedOriginal) {
        consider({ reason: "Tên gốc giống hệt khi bỏ dấu câu và khoảng trắng", score: 95, category: "exact" });
      }

      // 4. Chinese name structure (titles, nicknames, reduplication) & Vietnamese mapped name signals
      if (!best) {
        consider(matchChinesePair(a.zh, b.zh, charA.original, charB.original));
        consider(matchVietnamesePair(a.vi, b.vi, charA.mapped, charB.mapped));
      }

      // 5. Substring & Levenshtein fallback (guarded against numbered extras and rank-numbered siblings)
      if (!best && !differsOnlyByNumbersOrRank(a.strippedOriginal, b.strippedOriginal) &&
          !differsOnlyByNumbersOrRank(a.vi.norm, b.vi.norm)) {
        const origA = a.strippedOriginal;
        const origB = b.strippedOriginal;
        const minLen = Math.min(origA.length, origB.length);
        const maxLen = Math.max(origA.length, origB.length);
        const dist = levenshtein(origA, origB, 2);

        if (minLen >= 2 && (origA.includes(origB) || origB.includes(origA))) {
          consider({
            reason: `Tên gốc chứa nhau (${charA.original} ↔ ${charB.original})`,
            score: 81,
            category: "similar"
          });
        } else if (maxLen >= 3 && dist === 1) {
          consider({
            reason: `Tên gốc chỉ khác nhau 1 ký tự (${charA.original} ↔ ${charB.original})`,
            score: 80,
            category: "similar"
          });
        } else if (maxLen >= 5 && dist === 2) {
          consider({
            reason: `Tên gốc chỉ khác nhau 2 ký tự (${charA.original} ↔ ${charB.original})`,
            score: 75,
            category: "similar"
          });
        }
      }

      if (best) {
        suggestions.push({
          charA,
          charB,
          reason: best.reason,
          matchScore: best.score,
          category: best.category
        });
      }
    }
  }

  return suggestions.sort((a, b) => b.matchScore - a.matchScore);
}

function canonicalKeepPriority(person: CharacterName): number {
  let score = 0;
  if (person.mappedManuallyEdited || person.source === "manual") score += 100;
  const zh = parseChineseName(stripPunctuationAndSpaces(person.original));
  const vi = parseVietnameseName(person.mapped);
  if (zh?.kind === "full") score += 25;
  else if (zh?.kind === "titled_full") score += 5;
  if (!vi.hadAffix && vi.tokens.length >= 2) score += 15;
  if (person.role && person.role !== "Chưa rõ") score += 10;
  if (person.thirdPerson) score += 8;
  if (person.aliases?.length) score += 6;
  if (person.note) score += 4;
  return score;
}

export function suggestedMerge(pair: CharacterMergeSuggestion): CharacterMerge {
  const scoreA = canonicalKeepPriority(pair.charA);
  const scoreB = canonicalKeepPriority(pair.charB);
  return scoreB > scoreA
    ? { keep: pair.charB, remove: pair.charA }
    : { keep: pair.charA, remove: pair.charB };
}

export function isSafeExactDuplicatePair(pair: CharacterMergeSuggestion): boolean {
  const origA = stripPunctuationAndSpaces(pair.charA.original);
  const origB = stripPunctuationAndSpaces(pair.charB.original);
  return Boolean(origA && origA === origB);
}
