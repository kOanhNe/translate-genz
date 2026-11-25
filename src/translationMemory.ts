import {
  deduplicateRelationships,
  getCanonicalPairKey,
  inferHonorificType,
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
  STORY_TERM_KINDS,
  type CharacterName,
  type CharacterRelationship,
  type HonorificTerm,
  type Story,
  type StoryTerm,
  type TranslateResponse
} from "./types";

export function replaceStoryCharacters(story: Story, characters: CharacterName[]): Story {
  if (characters === story.characters) return story;
  const characterRelationships = reconcileRelationships(story.characterRelationships || [], story.characters || [], characters);
  const recentCharacters = [...new Set((story.recentCharacters || [])
    .map((name) => resolveCharacter(characters, name)?.original)
    .filter((name): name is string => Boolean(name)))];
  return { ...story, characters, characterRelationships, recentCharacters };
}

export interface CharacterMerge {
  keep: CharacterName;
  remove: CharacterName;
}

export function mergeStoryCharacterPairs(story: Story, pairs: CharacterMerge[]): Story {
  const characters = pairs.reduce((people, { keep, remove }) => {
    if (keep === remove || !people.includes(keep) || !people.includes(remove)) return people;
    const thirdPerson = remove.thirdPersonManuallyEdited && !keep.thirdPersonManuallyEdited ? remove : keep;
    const role = keep.roleManuallyEdited || (keep.role && keep.role !== "Chưa rõ") || !remove.role ? keep : remove;
    const notes = [...new Set([keep.note, remove.note].filter(Boolean))];
    const merged: CharacterName = {
      ...keep,
      mappedManuallyEdited: true,
      role: role.role,
      roleManuallyEdited: role.roleManuallyEdited,
      aliases: normalizeAliases([...(keep.aliases || []), remove.original, ...(remove.aliases || [])], keep.original),
      aliasesManuallyEdited: keep.aliasesManuallyEdited || remove.aliasesManuallyEdited,
      thirdPerson: thirdPerson.thirdPersonManuallyEdited ? thirdPerson.thirdPerson : thirdPerson.thirdPerson || remove.thirdPerson,
      thirdPersonManuallyEdited: thirdPerson.thirdPersonManuallyEdited,
      note: notes.join(" · ") || undefined
    };
    return people.filter((person) => person !== remove).map((person) => person === keep ? merged : person);
  }, story.characters);
  return replaceStoryCharacters(story, characters);
}

function reconcileRelationships(relationships: CharacterRelationship[], before: CharacterName[], people: CharacterName[]) {
  const linked = resolveRelationshipCharacters(relationships, before);
  const resolved = resolveRelationshipCharacters(linked, people);
  const remaining = new Set(people.flatMap((person) => [person.original, ...(person.aliases || [])]).map(memoryKey));
  const removed = new Set(before.map(({ original }) => memoryKey(original)).filter((key) => !remaining.has(key)));
  return deduplicateRelationships(resolved.filter((row) =>
    !removed.has(memoryKey(row.personAOriginal)) && !removed.has(memoryKey(row.personBOriginal)))).deduped;
}

function isConfirmedCharacter(person: CharacterName): boolean {
  return person.source === "manual" || person.manuallyEdited === true || person.mappedManuallyEdited === true ||
    person.roleManuallyEdited === true || person.aliasesManuallyEdited === true || person.thirdPersonManuallyEdited === true;
}

export function isUnconfirmedHonorificCharacter(person: CharacterName): boolean {
  return !isConfirmedCharacter(person) &&
    (isKinshipOrHonorificTerm(person.original) || isKinshipOrHonorificTerm(person.mapped));
}

function inferItem(person: CharacterName): boolean {
  const role = memoryKey(person.role);
  if (/^(?:vật phẩm|pháp bảo|bảo vật|đan dược|vũ khí|binh khí|trang bị|phần thưởng|đạo cụ)(?:$|[\s:,(])/u.test(role)) return true;
  if (/^(?:nhân vật|nam chính|nữ chính|nam phụ|nữ phụ|người|bạn|anh trai|em gái)(?:$|[\s:,(])/u.test(role)) return false;
  return /(?:[补補靈灵]丹|丹[药藥瓶]|[药藥][剂劑]|[宝寶]箱|[护護]符|[宝寶][剑劍]|秘[笈籍]|[剑劍][谱譜]|[装裝][备備]|道具|法[宝寶]|[奖獎][励勵])$/u.test(person.original.trim());
}

function termFromCharacter(person: CharacterName, kind: StoryTerm["kind"], source: StoryTerm["source"]): StoryTerm {
  return { original: person.original, mapped: person.mapped, kind, note: person.note || undefined, source };
}

export function moveCharacterToStoryTerm(story: Story, person: CharacterName, kind: StoryTerm["kind"]): Story {
  if (!story.characters.includes(person)) return story;
  const glossary = story.glossary || [];
  const existing = glossary.find((term) => memoryKey(term.original) === memoryKey(person.original));
  const term = existing ? { ...existing, kind, source: "manual" as const } : termFromCharacter(person, kind, "manual");
  return {
    ...replaceStoryCharacters(story, story.characters.filter((entry) => entry !== person)),
    glossary: existing ? glossary.map((entry) => entry === existing ? term : entry) : mergeStoryTerms(glossary, [term])
  };
}

export function moveCharacterToHonorific(
  story: Story,
  person: CharacterName,
  type: HonorificTerm["type"] = inferHonorificType(person.original, person.mapped)
): Story {
  if (!story.characters.includes(person)) return story;
  const original = person.original.trim();
  const mapped = (person.mapped || person.original).trim();
  const honorifics = story.honorificTerms || [];
  const existing = honorifics.find((term) => memoryKey(term.original) === memoryKey(original));
  const nextTerm: HonorificTerm = existing
    ? { ...existing, mapped: mapped || existing.mapped, type, note: person.note || existing.note, source: "manual" }
    : { original, mapped, type, note: person.note || undefined, source: "manual" };
  return {
    ...replaceStoryCharacters(story, story.characters.filter((entry) => entry !== person)),
    honorificTerms: existing
      ? honorifics.map((entry) => entry === existing ? nextTerm : entry)
      : [...honorifics, nextTerm]
  };
}

function separateHonorifics(people: CharacterName[], honorificTerms: HonorificTerm[]) {
  const moved = people.filter((person) => person && memoryKey(person.original) &&
    isUnconfirmedHonorificCharacter(person));
  if (!moved.length) return { people, honorificTerms };
  const excluded = new Set(moved);
  const converted: HonorificTerm[] = moved
    .filter((person) => !isBarePronoun(person.original) && memoryKey(person.mapped || person.original))
    .map((person) => ({
      original: person.original.trim(),
      mapped: (person.mapped || person.original).trim(),
      type: inferHonorificType(person.original, person.mapped),
      note: person.note || undefined,
      source: person.source === "manual" ? "manual" : "auto"
    }));
  return {
    people: people.filter((person) => !excluded.has(person)),
    honorificTerms: mergeDetectedHonorifics(honorificTerms, converted)
  };
}

function separateItems(people: CharacterName[], glossary: StoryTerm[]) {
  const terms = new Set(glossary.filter((term) => term.kind !== "other" || term.source === "manual").map((term) => memoryKey(term.original)));
  const items = people.filter((person) => person && memoryKey(person.original) && !isConfirmedCharacter(person) &&
    (terms.has(memoryKey(person.original)) || inferItem(person)));
  if (!items.length) return { people, glossary };
  const excluded = new Set(items);
  return {
    people: people.filter((person) => !excluded.has(person)),
    glossary: mergeStoryTerms(glossary, items.filter((person) => !terms.has(memoryKey(person.original)))
      .map((person) => termFromCharacter(person, "item", "auto")))
  };
}

export function separateStoryItems(story: Story): Story {
  const byHonorific = separateHonorifics(story.characters, story.honorificTerms || []);
  const byItem = separateItems(byHonorific.people, story.glossary || []);
  if (byItem.people === story.characters) return story;
  return {
    ...replaceStoryCharacters(story, byItem.people),
    honorificTerms: byHonorific.honorificTerms ?? story.honorificTerms,
    glossary: byItem.glossary
  };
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
  knownCharacters: CharacterName[],
  knownTerms: StoryTerm[]
): DetectedTranslationMemory {
  const source = memoryKey(sourceText);
  const translation = memoryKey(translatedText);
  const inSource = (value: string) => containsOriginal(source, value);
  const appearsInSource = (character: CharacterName) =>
    [character.original, ...(character.aliases || [])].some(inSource);

  const detectedCharacters: CharacterName[] = [];
  const detectedHonorifics: HonorificTerm[] = [];
  const detectedRelationships: CharacterRelationship[] = [];
  const groundedTerms = (Array.isArray(result.detectedTerms) ? result.detectedTerms : [])
    .filter((term) => inSource(term?.original) && includesVietnamesePhrase(translation, term.mapped) &&
      !isBarePronoun(term.original) && !isKinshipOrHonorificTerm(term.original) && Object.hasOwn(STORY_TERM_KINDS, term.kind))
    .map((term): StoryTerm => ({
      original: term.original.trim(), mapped: term.mapped.trim(), kind: term.kind,
      note: typeof term.note === "string" ? term.note.trim().slice(0, 180) || undefined : undefined,
      source: "auto"
    }));
  const termKeys = new Set([...knownTerms, ...groundedTerms.filter(({ kind }) => kind !== "other")]
    .map(({ original }) => memoryKey(original)));
  const inferredTerms: StoryTerm[] = [];

  function recordHonorific(item: HonorificTerm) {
    if (!inSource(item?.original) || isBarePronoun(item.original) || !includesVietnamesePhrase(translation, item.mapped)) return;
    const known = resolveCharacter(knownCharacters, item.original);
    if (known && isConfirmedCharacter(known)) return;
    const type = item.type === "third_person" || item.type === "honorific" ? item.type : "kinship";
    detectedHonorifics.push({ original: item.original.trim(), mapped: item.mapped.trim(), type, source: "auto" });
  }

  for (const item of Array.isArray(result.detectedCharacters) ? result.detectedCharacters : []) {
    if (!memoryKey(item?.original) || isBarePronoun(item.original)) continue;
    const known = resolveCharacter(knownCharacters, item.original);
    if (!(known && isConfirmedCharacter(known)) &&
        (isKinshipOrHonorificTerm(item.original) || isKinshipOrHonorificTerm(item.mapped))) {
      recordHonorific({
        original: item.original,
        mapped: item.mapped,
        type: inferHonorificType(item.original, item.mapped)
      });
      continue;
    }
    if (!known && isBarePronoun(item.mapped)) continue;
    if (!known || !isConfirmedCharacter(known)) {
      if (termKeys.has(memoryKey(item.original))) continue;
      if (inSource(item.original) && includesVietnamesePhrase(translation, item.mapped) && inferItem(item)) {
        inferredTerms.push(termFromCharacter(item, "item", "auto"));
        termKeys.add(memoryKey(item.original));
        continue;
      }
    }
    const original = known?.original || item.original.trim();
    const mapped = known?.mapped || (typeof item.mapped === "string" ? item.mapped.trim() : "");
    // An unregistered name needs a visible mention in the source and its name in the translation.
    if (!mapped || !(known ? appearsInSource(known) : inSource(original) && includesVietnamesePhrase(translation, mapped))) continue;
    const aliases = normalizeAliases(item.aliases, original).filter((alias) =>
      !termKeys.has(memoryKey(alias)) && inSource(alias) && source.replaceAll(memoryKey(original), "").includes(memoryKey(alias))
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

  for (const person of detectedCharacters) {
    person.aliases = person.aliases?.filter((alias) => !termKeys.has(memoryKey(alias)));
  }

  for (const item of Array.isArray(result.detectedHonorifics) ? result.detectedHonorifics : []) recordHonorific(item);

  const characters = mergeDetectedCharacters(knownCharacters.filter((person) =>
    person && (isConfirmedCharacter(person) || !termKeys.has(memoryKey(person.original)))), detectedCharacters);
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

  const detectedTerms = mergeStoryTerms([], [...groundedTerms.filter((term) =>
    !resolveCharacter(characters, term.original)), ...inferredTerms]);
  const mentions = characters.flatMap((character) => {
    const names = [character.original, ...(character.aliases || [])].filter(inSource);
    return names.length ? [{ original: character.original, position: Math.max(...names.map((name) => source.lastIndexOf(memoryKey(name)))) }] : [];
  });
  const recentCharacters = [...new Set(mentions.sort((a, b) => b.position - a.position).map((mention) => mention.original))].slice(0, 6);
  return { detectedCharacters, detectedHonorifics, detectedRelationships, detectedTerms, recentCharacters };
}

export function createTranslationMemory(saved: TranslationMemory) {
  const savedPeople = saved.characterNames.filter((person) => memoryKey(person?.original));
  const initialHonorifics = saved.honorificTerms.filter((term) => memoryKey(term?.original) && !isBarePronoun(term.original));
  const byHonorific = separateHonorifics(savedPeople, initialHonorifics);
  const separated = separateItems(byHonorific.people, mergeStoryTerms([], saved.glossary || []));
  let characters = separated.people;
  let honorifics = byHonorific.honorificTerms ?? initialHonorifics;
  let relationships = reconcileRelationships(saved.characterRelationships, savedPeople, characters);
  let glossary = separated.glossary;
  let recentCharacters = (saved.recentCharacters || []).filter((name) => memoryKey(name)).slice(0, 6);
  const detected: DetectedTranslationMemory = {
    detectedCharacters: [], detectedHonorifics: [], detectedRelationships: [], detectedTerms: [], recentCharacters
  };

  return {
    detected,
    learn(result: Partial<TranslateResponse>, source: string, translation: string) {
      const next = cleanDetection(result, source, translation, characters, glossary);
      const previous = characters;
      const combinedNames = mergeDetectedCharacters(characters, next.detectedCharacters);
      honorifics = mergeDetectedHonorifics(honorifics, next.detectedHonorifics);
      glossary = mergeStoryTerms(glossary, next.detectedTerms);
      characters = separateItems(combinedNames, glossary).people;
      if (characters !== combinedNames) relationships = reconcileRelationships(relationships, previous, characters);
      relationships = mergeDetectedRelationships(relationships, next.detectedRelationships, characters);
      if (next.recentCharacters.length) recentCharacters = next.recentCharacters;
      const prior = detected.detectedCharacters;
      const combinedDetected = mergeDetectedCharacters(prior, next.detectedCharacters);
      detected.detectedCharacters = separateItems(combinedDetected, glossary).people;
      detected.detectedHonorifics = mergeDetectedHonorifics(detected.detectedHonorifics, next.detectedHonorifics);
      const kept = combinedDetected === detected.detectedCharacters
        ? detected.detectedRelationships : reconcileRelationships(detected.detectedRelationships, prior, characters);
      detected.detectedRelationships = mergeDetectedRelationships(kept, next.detectedRelationships, characters);
      detected.detectedTerms = mergeStoryTerms(detected.detectedTerms, next.detectedTerms);
      detected.recentCharacters = recentCharacters;
    },
    prompt(segment?: string, surrounding = "") {
      const names = characters.filter((character) => memoryKey(character?.original) && memoryKey(character?.mapped) &&
        (isConfirmedCharacter(character) || (!isBarePronoun(character.original) && !isBarePronoun(character.mapped))));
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
