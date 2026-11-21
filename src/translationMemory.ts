import {
  deduplicateRelationships,
  getCanonicalPairKey,
  isBarePronoun,
  isKinshipOrHonorificTerm,
  memoryKey,
  mergeStoryTerms,
  mergeDetectedCharacters,
  mergeDetectedHonorifics,
  mergeDetectedRelationships,
  normalizeAliases,
  resolveCharacter,
  resolveRelationshipCharacters,
  sanitizeVietnameseNote,
  type CharacterName,
  type CharacterRelationship,
  type HonorificTerm,
  type Story,
  type StoryTerm,
  type TranslateResponse
} from "./types";

export function replaceStoryCharacters(story: Story, characters: CharacterName[]): Story {
  if (characters === story.characters) return story;
  const linked = resolveRelationshipCharacters(story.characterRelationships || [], story.characters || []);
  const characterRelationships = deduplicateRelationships(resolveRelationshipCharacters(linked, characters)).deduped;
  const recentCharacters = [...new Set((story.recentCharacters || [])
    .map((name) => resolveCharacter(characters, name)?.original)
    .filter((name): name is string => Boolean(name)))];
  return { ...story, characters, characterRelationships, recentCharacters };
}

export interface DetectedTranslationMemory {
  detectedCharacters: CharacterName[];
  detectedHonorifics: HonorificTerm[];
  detectedRelationships: CharacterRelationship[];
  detectedTerms: StoryTerm[];
  recentCharacters: string[];
}

interface TranslationMemory {
  characterNames: CharacterName[];
  honorificTerms: HonorificTerm[];
  characterRelationships: CharacterRelationship[];
  glossary?: StoryTerm[];
  recentCharacters?: string[];
}

function includesVietnamesePhrase(text: string, phrase: string): boolean {
  const escaped = memoryKey(phrase).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Boolean(escaped) && new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").test(text);
}

function containsOriginal(normalizedSource: string, original: string): boolean {
  const key = memoryKey(original);
  return Boolean(key) && (/\p{Script=Han}/u.test(key) ? normalizedSource.includes(key) : includesVietnamesePhrase(normalizedSource, key));
}

function cleanDetection(
  result: Partial<TranslateResponse>,
  sourceText: string,
  translatedText: string,
  knownCharacters: CharacterName[]
): DetectedTranslationMemory {
  const source = memoryKey(sourceText);
  const translation = memoryKey(translatedText);
  const inSource = (value: string) => containsOriginal(source, value);
  const appearsInSource = (character: CharacterName) =>
    [character.original, ...(character.aliases || [])].some(inSource);

  const detectedCharacters: CharacterName[] = [];
  const detectedHonorifics: HonorificTerm[] = [];
  const detectedRelationships: CharacterRelationship[] = [];

  function recordHonorific(item: HonorificTerm) {
    if (!inSource(item?.original) || isBarePronoun(item.original) || !includesVietnamesePhrase(translation, item.mapped)) return;
    const type = item.type === "third_person" || item.type === "honorific" ? item.type : "kinship";
    detectedHonorifics.push({ original: item.original.trim(), mapped: item.mapped.trim(), type, source: "auto" });
  }

  for (const item of Array.isArray(result.detectedCharacters) ? result.detectedCharacters : []) {
    if (!memoryKey(item?.original) || isBarePronoun(item.original)) continue;
    if (isKinshipOrHonorificTerm(item.original)) {
      recordHonorific(item);
      continue;
    }
    if (isBarePronoun(item.mapped) || isKinshipOrHonorificTerm(item.mapped)) continue;
    const known = resolveCharacter(knownCharacters, item.original);
    const original = known?.original || item.original.trim();
    const mapped = known?.mapped || (typeof item.mapped === "string" ? item.mapped.trim() : "");
    // An unregistered name needs a visible mention in the source and its name in the translation.
    if (!mapped || !(known ? appearsInSource(known) : inSource(original) && includesVietnamesePhrase(translation, mapped))) continue;
    const aliases = normalizeAliases(item.aliases, original).filter((alias) =>
      inSource(alias) && source.replaceAll(memoryKey(original), "").includes(memoryKey(alias))
    );
    const thirdPerson = typeof item.thirdPerson === "string" ? item.thirdPerson.trim() : "";
    detectedCharacters.push({
      original,
      mapped,
      role: sanitizeVietnameseNote(typeof item.role === "string" ? item.role : undefined) || "Chưa rõ",
      aliases,
      thirdPerson: thirdPerson.length <= 30 && !/[\n\r/,;–—-]/u.test(thirdPerson) &&
        includesVietnamesePhrase(translation, thirdPerson) ? thirdPerson : undefined,
      source: "auto"
    });
  }

  for (const item of Array.isArray(result.detectedHonorifics) ? result.detectedHonorifics : []) recordHonorific(item);

  const characters = mergeDetectedCharacters(knownCharacters, detectedCharacters);
  for (const item of Array.isArray(result.detectedRelationships) ? result.detectedRelationships : []) {
    if (!memoryKey(item?.aToB)) continue;
    const a = resolveCharacter(characters, item.personA);
    const b = resolveCharacter(characters, item.personB);
    if (!a || !b || a === b || !appearsInSource(a) || !appearsInSource(b)) continue;
    detectedRelationships.push({
      id: `rel-auto-${getCanonicalPairKey(a.original, b.original)}`,
      personA: a.mapped,
      personB: b.mapped,
      personAOriginal: a.original,
      personBOriginal: b.original,
      aToB: item.aToB.trim(),
      bToA: typeof item.bToA === "string" ? item.bToA.trim() || undefined : undefined,
      context: typeof item.context === "string" ? sanitizeVietnameseNote(item.context) || undefined : undefined,
      source: "auto"
    });
  }

  const detectedTerms = (Array.isArray(result.detectedTerms) ? result.detectedTerms : [])
    .filter((term) => inSource(term?.original) && includesVietnamesePhrase(translation, term.mapped) &&
      !resolveCharacter(characters, term.original) && !isKinshipOrHonorificTerm(term.original))
    .map((term): StoryTerm => ({
      original: term.original,
      mapped: term.mapped,
      kind: term.kind,
      note: typeof term.note === "string" ? term.note.trim().slice(0, 180) || undefined : undefined,
      source: "auto"
    }));
  const mentions = characters.flatMap((character) => {
    const names = [character.original, ...(character.aliases || [])].filter(inSource);
    return names.length ? [{ original: character.original, position: Math.max(...names.map((name) => source.lastIndexOf(memoryKey(name)))) }] : [];
  });
  const recentCharacters = [...new Set(mentions.sort((a, b) => b.position - a.position).map((mention) => mention.original))].slice(0, 6);
  return { detectedCharacters, detectedHonorifics, detectedRelationships, detectedTerms, recentCharacters };
}

export function createTranslationMemory(saved: TranslationMemory) {
  let characters = saved.characterNames;
  let honorifics = saved.honorificTerms.filter((term) => memoryKey(term?.original) && !isBarePronoun(term.original));
  let relationships = deduplicateRelationships(resolveRelationshipCharacters(saved.characterRelationships, characters)).deduped;
  let glossary = mergeStoryTerms([], saved.glossary || []);
  let recentCharacters = (saved.recentCharacters || []).filter((name) => memoryKey(name)).slice(0, 6);
  const detected: DetectedTranslationMemory = {
    detectedCharacters: [], detectedHonorifics: [], detectedRelationships: [], detectedTerms: [], recentCharacters
  };

  return {
    detected,
    learn(result: Partial<TranslateResponse>, source: string, translation: string) {
      const next = cleanDetection(result, source, translation, characters);
      characters = mergeDetectedCharacters(characters, next.detectedCharacters);
      honorifics = mergeDetectedHonorifics(honorifics, next.detectedHonorifics);
      relationships = mergeDetectedRelationships(relationships, next.detectedRelationships, characters);
      glossary = mergeStoryTerms(glossary, next.detectedTerms);
      if (next.recentCharacters.length) recentCharacters = next.recentCharacters;
      detected.detectedCharacters = mergeDetectedCharacters(detected.detectedCharacters, next.detectedCharacters);
      detected.detectedHonorifics = mergeDetectedHonorifics(detected.detectedHonorifics, next.detectedHonorifics);
      detected.detectedRelationships = mergeDetectedRelationships(detected.detectedRelationships, next.detectedRelationships, characters);
      detected.detectedTerms = mergeStoryTerms(detected.detectedTerms, next.detectedTerms);
      detected.recentCharacters = recentCharacters;
    },
    prompt(segment?: string, surrounding = "") {
      const names = characters.filter((character) => memoryKey(character?.original) && memoryKey(character?.mapped) &&
        !isBarePronoun(character.original) && !isKinshipOrHonorificTerm(character.original));
      const source = segment === undefined ? undefined : memoryKey(`${segment}\n${surrounding}`);
      const recent = new Set(recentCharacters.map(memoryKey));
      const selectedNames = names.length <= 12 || source === undefined ? names : names.filter((character) =>
        recent.has(memoryKey(character.original)) ||
        [character.original, ...normalizeAliases(character.aliases, character.original)].some((name) => containsOriginal(source, name))
      );
      const selectedKeys = new Set(selectedNames.flatMap((character) => [memoryKey(character.original), memoryKey(character.mapped)]));
      const selectedRelationships = source === undefined || relationships.length <= 12 ? relationships : relationships.filter((row) =>
        selectedKeys.has(memoryKey(row.personAOriginal || row.personA)) &&
        selectedKeys.has(memoryKey(row.personBOriginal || row.personB))
      );
      const terms = honorifics.filter((term) => memoryKey(term?.original) && memoryKey(term?.mapped) &&
        (source === undefined || honorifics.length <= 12 || containsOriginal(source, term.original)));
      const selectedGlossary = glossary.filter((entry) => source === undefined || containsOriginal(source, entry.original));
      const entries: string[] = [];
      if (selectedNames.length) {
        entries.push("Tên và ngôi ba theo từng người: " + JSON.stringify(selectedNames.map((character) => ({
          original: character.original,
          mapped: character.mapped,
          aliases: normalizeAliases(character.aliases, character.original)
            .filter((alias) => resolveCharacter(names, alias) === character),
          role: character.role,
          note: character.note,
          thirdPerson: character.thirdPerson
        }))));
      }
      if (terms.length) {
        entries.push("Danh xưng và cách dịch theo ngữ cảnh: " + JSON.stringify(terms.map(({ original, mapped, type, note }) => ({
          original, mapped, type, note
        }))));
      }
      if (selectedRelationships.length) {
        entries.push("Cặp xưng hô theo chiều người nói → người nghe: " + JSON.stringify(selectedRelationships.map(({
          personA, personB, personAOriginal, personBOriginal, aToB, bToA, context, note
        }) => ({ personA, personB, personAOriginal, personBOriginal, aToB, bToA, context, note }))));
      }
      if (selectedGlossary.length) {
        entries.push("Tên trường, địa danh, sự kiện và thuật ngữ đã chốt: " +
          JSON.stringify(selectedGlossary.map(({ original, mapped, kind, note }) => ({ original, mapped, kind, note }))));
      }
      if (!entries.length) return "";

      return `
[BỘ NHỚ TRUYỆN — ƯU TIÊN HƠN GỢI Ý VĂN PHONG VÀ MẶC ĐỊNH THỂ LOẠI]
- Dùng tên dịch đã lưu cho đúng người, kể cả khi gặp tên khác của họ. Tên khác chỉ là định danh, không tự thêm tên vào câu không gọi tên.
- Áp dụng aToB cho lời A nói trực tiếp với B và bToA cho chiều ngược lại. Không suy ra chiều còn thiếu bằng cách đảo máy móc.
- thirdPerson là cách gọi khi nhắc đến đúng người. Các cách ngăn bằng dấu / là lựa chọn theo sắc thái, không in nguyên cụm có dấu / vào câu dịch.
- Tránh nhắc lại tên đầy đủ liên tiếp. Nếu người đọc vẫn rõ chủ thể, dùng ngôi ba đã lưu hoặc lược chủ ngữ. Nhắc tên ở chỗ đổi người nói, đổi điểm nhìn hoặc khi đại từ dễ nhầm. Giữ nguyên khi việc gọi tên trong nguyên tác có dụng ý.
- Không cố định 他, 她, 他们 cho cả truyện. Lần theo người làm hành động và điểm nhìn, tránh suy đoán giới tính hoặc vai vế.
- Áp dụng từ thân tộc và kính ngữ theo quan hệ trong câu, không coi danh xưng chung là tên riêng.
- Dùng đúng cách dịch đã chốt cho thuật ngữ truyện khi chỉ cùng một khái niệm. Ghi chú giúp phân biệt ngữ cảnh.
${entries.join("\n")}`;
    }
  };
}
