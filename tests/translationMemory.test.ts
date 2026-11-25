import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslationMemory, mergeStoryCharacterPairs, moveCharacterToHonorific, moveCharacterToStoryTerm, separateStoryItems } from "../src/translationMemory";
import { normalizeStoryData } from "../src/services/storage";
import { detectMergeSuggestions, suggestedMerge } from "../src/characterDuplicateDetection";
import { isKinshipOrHonorificTerm, mergeDetectedCharacters, mergeDetectedRelationships, resolveRelationshipCharacters } from "../src/types";
import type { CharacterName, CharacterRelationship, Story } from "../src/types";

const wan: CharacterName = { original: "林晚", mapped: "Lâm Vãn", aliases: ["阿晚"], thirdPerson: "cô ấy" };
const chen: CharacterName = { original: "陆沉", mapped: "Lục Trầm" };

test("learns grounded aliases and per-character narration, without saving generic pronouns", () => {
  const memory = createTranslationMemory({ characterNames: [], honorificTerms: [], characterRelationships: [] });
  memory.learn({
    detectedCharacters: [
      { ...wan, aliases: ["阿晚", "她", "小姐", "小林"], thirdPerson: "cô ấy" },
      { original: "赵六", mapped: "Triệu Lục" },
      { original: "她", mapped: "cô ấy" }
    ],
    detectedHonorifics: [
      { original: "她", mapped: "cô ấy", type: "third_person" },
      { original: "小姐", mapped: "tiểu thư", type: "honorific" }
    ]
  }, "林晚抬头。有人喊：阿晚，小姐在等你！她点点头。", "Lâm Vãn ngẩng đầu. Có người gọi: A Vãn, tiểu thư đang đợi cô! Cô ấy gật đầu.");

  assert.deepEqual(memory.detected.detectedCharacters.map(({ original, aliases, thirdPerson }) => ({ original, aliases, thirdPerson })), [
    { original: "林晚", aliases: ["阿晚"], thirdPerson: "cô ấy" }
  ]);
  assert.deepEqual(memory.detected.detectedHonorifics.map(({ original }) => original), ["小姐"]);
  assert.match(memory.prompt(), /"thirdPerson":"cô ấy"/);
  assert.match(memory.prompt(), /"aliases":\["阿晚"\]/);
});

test("an existing alias resolves to the saved character and manual fields survive later guesses", () => {
  const saved = [{ ...wan, source: "manual" as const, aliasesManuallyEdited: true, thirdPersonManuallyEdited: true }, chen];
  const next = mergeDetectedCharacters(saved, [
    { original: "阿晚", mapped: "Lâm Uyển", aliases: ["晚晚", "陆沉"], thirdPerson: "ả ta" }
  ]);
  assert.equal(next, saved);
  const ambiguous = createTranslationMemory({
    characterNames: [wan, { ...chen, aliases: ["阿晚"] }], honorificTerms: [], characterRelationships: []
  });
  assert.doesNotMatch(ambiguous.prompt(), /"阿晚"/);
});

test("merging two names keeps the chosen spelling and reconnects both directions of address", () => {
  const keep: CharacterName = { ...wan, note: "Bạn thời nhỏ" };
  const duplicate: CharacterName = {
    original: "林 晚", mapped: "Lâm Uyển", aliases: ["晚儿"], thirdPerson: "nàng ấy", thirdPersonManuallyEdited: true,
    role: "Nữ chính", note: "Từng sống ở Vân Thành"
  };
  const story: Story = {
    id: "merge", name: "Truyện", genre: "auto", pronoun: "auto", customPronoun: "",
    characters: [keep, duplicate, chen], recentCharacters: [duplicate.original, keep.original],
    characterRelationships: [
      { id: "manual", personA: duplicate.mapped, personB: chen.mapped, aToB: "ta - chàng", bToA: "ta - nàng", source: "manual" },
      { id: "auto", personA: chen.mapped, personB: keep.mapped, aToB: "tôi - cậu", source: "auto" },
      { id: "self", personA: keep.mapped, personB: duplicate.mapped, aToB: "ta - ngươi" }
    ]
  };
  const merged = mergeStoryCharacterPairs(story, [{ keep, remove: duplicate }]);
  assert.deepEqual(merged.characters.map(({ original, mapped }) => [original, mapped]), [["林晚", "Lâm Vãn"], ["陆沉", "Lục Trầm"]]);
  assert.deepEqual(merged.characters[0].aliases, ["阿晚", "林 晚", "晚儿"]);
  assert.equal(merged.characters[0].thirdPerson, "nàng ấy");
  assert.equal(merged.characters[0].role, "Nữ chính");
  assert.equal(merged.characters[0].note, "Bạn thời nhỏ · Từng sống ở Vân Thành");
  assert.deepEqual(merged.recentCharacters, [keep.original]);
  assert.deepEqual(merged.characterRelationships?.map(({ id, personA, personAOriginal, aToB, bToA }) =>
    ({ id, personA, personAOriginal, aToB, bToA })),
    [{ id: "manual", personA: keep.mapped, personAOriginal: keep.original, aToB: "ta - chàng", bToA: "ta - nàng" }]);

  const learned = mergeDetectedCharacters(merged.characters, [{ ...duplicate, thirdPerson: "cô ta" }]);
  assert.equal(learned, merged.characters);
  assert.equal(mergeStoryCharacterPairs(merged, [{ keep, remove: duplicate }]), merged);
});

test("a learned reverse row cannot replace a manually saved relation", () => {
  const saved: CharacterRelationship[] = [{
    id: "manual", personA: "Lâm Vãn", personB: "Lục Trầm", aToB: "tớ - cậu",
    bToA: "mình - cậu", source: "manual", personAOriginal: "林晚", personBOriginal: "陆沉"
  }];
  const opposite: CharacterRelationship = {
    id: "auto", personA: "陆沉", personB: "阿晚", aToB: "ta - ngươi", bToA: "ta - chàng", source: "auto"
  };
  assert.equal(mergeDetectedRelationships(saved, [opposite], [wan, chen]), saved);
  const renamed = resolveRelationshipCharacters(saved, [{ ...wan, mapped: "Lâm Uyển" }, chen]);
  assert.equal(renamed[0].personA, "Lâm Uyển");
  assert.equal(renamed[0].aToB, "tớ - cậu");
  const missingReverse = [{ ...saved[0], bToA: undefined }];
  assert.equal(mergeDetectedRelationships(missingReverse, [opposite], [wan, chen])[0].bToA, "ta - ngươi");
  const clearedReverse = [{ ...missingReverse[0], reverseManuallyCleared: true }];
  assert.equal(mergeDetectedRelationships(clearedReverse, [opposite], [wan, chen])[0].bToA, undefined);
});

test("learned relationships require two identified characters in the translated segment and keep their direction", () => {
  const memory = createTranslationMemory({ characterNames: [wan, chen], honorificTerms: [], characterRelationships: [] });
  const relationship = { id: "ignore", personA: "阿晚", personB: "陆沉", aToB: "tớ - cậu" };
  memory.learn({ detectedRelationships: [relationship] }, "阿晚笑了。", "Lâm Vãn mỉm cười.");
  assert.equal(memory.detected.detectedRelationships.length, 0);
  memory.learn({ detectedRelationships: [relationship] }, "阿晚对陆沉说：你好。", "Lâm Vãn nói với Lục Trầm: Chào cậu.");
  assert.deepEqual(memory.detected.detectedRelationships.map(({ personAOriginal, aToB, bToA }) => ({ personAOriginal, aToB, bToA })), [
    { personAOriginal: "林晚", aToB: "tớ - cậu", bToA: undefined }
  ]);
});

test("schools, places and items are learned from the actual segment and user edits are reused", () => {
  const memory = createTranslationMemory({
    characterNames: [wan],
    honorificTerms: [],
    characterRelationships: [],
    glossary: [{ original: "灵者大学", mapped: "Học viện Linh Giả", kind: "school", source: "manual" }]
  });
  memory.learn({
    detectedTerms: [
      { original: "灵者大学", mapped: "Đại học Linh Giả", kind: "school" },
      { original: "云城", mapped: "Vân Thành", kind: "place" },
      { original: "大补丹", mapped: "Đại Bổ Đan", kind: "item" },
      { original: "假的地方", mapped: "Giả Thành", kind: "place" },
      { original: "林晚", mapped: "Lâm Vãn", kind: "other" }
    ]
  }, "林晚从灵者大学去云城拿了大补丹。", "Lâm Vãn từ Đại học Linh Giả đến Vân Thành lấy Đại Bổ Đan.");

  assert.deepEqual(memory.detected.detectedTerms.map((term) => term.original), ["灵者大学", "云城", "大补丹"]);
  assert.match(memory.prompt("林晚在灵者大学上课。"), /Học viện Linh Giả/);
  assert.doesNotMatch(memory.prompt("林晚在灵者大学上课。"), /Đại học Linh Giả|Đại Bổ Đan|Vân Thành/);
  assert.match(memory.prompt("她又去云城了。"), /Vân Thành/);
});

test("a large profile sends matched and recent characters instead of the entire list", () => {
  const fillers = Array.from({ length: 15 }, (_, index) => ({ original: `路人${index}`, mapped: `Người qua đường ${index}` }));
  const memory = createTranslationMemory({
    characterNames: [wan, chen, ...fillers],
    honorificTerms: [],
    characterRelationships: [],
    recentCharacters: [chen.original]
  });
  const prompt = memory.prompt("阿晚回头看了一眼。");
  assert.match(prompt, /Lâm Vãn/);
  assert.match(prompt, /Lục Trầm/);
  assert.doesNotMatch(prompt, /Người qua đường/);
});

test("items reported as characters go to the glossary, including conflicting and earlier chunk detections", () => {
  const memory = createTranslationMemory({ characterNames: [wan], honorificTerms: [], characterRelationships: [] });
  const jade = { original: "青璃", mapped: "Thanh Ly" };
  memory.learn({ detectedCharacters: [jade] }, "林晚看着青璃。", "Lâm Vãn nhìn Thanh Ly.");
  memory.learn({
    detectedCharacters: [jade, { original: "大补丹", mapped: "Đại Bổ Đan" }, { ...wan, aliases: ["大补丹"] }],
    detectedTerms: [{ ...jade, kind: "item" }]
  }, "林晚把青璃和大补丹收入袋中。", "Lâm Vãn cất Thanh Ly và Đại Bổ Đan vào túi.");
  assert.deepEqual(memory.detected.detectedCharacters.map(({ original, aliases }) => ({ original, aliases: aliases || [] })), [
    { original: "林晚", aliases: [] }
  ]);
  assert.deepEqual(memory.detected.detectedTerms.map(({ original, kind }) => ({ original, kind })), [
    { original: "青璃", kind: "item" },
    { original: "大补丹", kind: "item" }
  ]);
  memory.learn({ detectedCharacters: [jade] }, "林晚拿出青璃。", "Lâm Vãn lấy Thanh Ly ra.");
  assert.doesNotMatch(memory.prompt().split("Tên trường, địa danh")[0], /Thanh Ly|Đại Bổ Đan/);
});

test("migrating legacy items preserves confirmed names and removes only invalid relationships", () => {
  const pill: CharacterName = { original: "大补丹", mapped: "Đại Bổ Đan", source: "auto" };
  const confirmed: CharacterName = { original: "金灵丹", mapped: "Kim Linh Đan", source: "manual" };
  const story: Story = {
    id: "old", name: "Truyện", genre: "auto", pronoun: "auto", customPronoun: "",
    characters: [wan, chen, pill, confirmed],
    characterRelationships: [
      { id: "legit", personA: wan.mapped, personB: chen.mapped, aToB: "tớ - cậu" },
      { id: "wrong", personA: wan.mapped, personB: pill.mapped, aToB: "ta - ngươi" }
    ]
  };
  const migrated = separateStoryItems(story);
  assert.deepEqual(migrated.characters, [wan, chen, confirmed]);
  assert.equal(migrated.glossary?.[0].kind, "item");
  assert.deepEqual(migrated.characterRelationships?.map(({ id }) => id), ["legit"]);
  const moved = moveCharacterToStoryTerm(migrated, confirmed, "item");
  assert.deepEqual(moved.characters, [wan, chen]);
  assert.deepEqual(moved.glossary?.map(({ source }) => source), ["auto", "manual"]);
  assert.equal(separateStoryItems(moved), moved);
});

test("kinship terms like cha, me, daddy are routed to honorifics instead of characters", () => {
  assert.equal(isKinshipOrHonorificTerm("cha"), true);
  assert.equal(isKinshipOrHonorificTerm("Mẹ"), true);
  assert.equal(isKinshipOrHonorificTerm("Daddy"), true);
  assert.equal(isKinshipOrHonorificTerm("爹地"), true);
  assert.equal(isKinshipOrHonorificTerm("爸爸"), true);
  assert.equal(isKinshipOrHonorificTerm("妈妈"), true);
  assert.equal(isKinshipOrHonorificTerm("mẹ ơi!"), true);
  assert.equal(isKinshipOrHonorificTerm("我爸"), true);
  assert.equal(isKinshipOrHonorificTerm("Sếp Charlie"), false);
  assert.equal(isKinshipOrHonorificTerm("Tiểu An"), false);
  assert.equal(isKinshipOrHonorificTerm("林晚"), false);

  const memory = createTranslationMemory({ characterNames: [], honorificTerms: [], characterRelationships: [] });
  memory.learn({
    detectedCharacters: [
      { original: "林晚", mapped: "Lâm Vãn", role: "Nữ chính" },
      { original: "爹地", mapped: "Daddy", role: "Cha" },
      { original: "爸爸", mapped: "Cha", role: "Cha" },
      { original: "妈妈", mapped: "Mẹ", role: "Mẹ" },
      { original: "老妈", mapped: "mẹ", role: "Mẹ" }
    ]
  }, "林晚喊了一声爹地、爸爸和妈妈，老妈笑了。", "Lâm Vãn gọi một tiếng Daddy, Cha và Mẹ, mẹ bật cười.");

  assert.deepEqual(memory.detected.detectedCharacters.map(({ original }) => original), ["林晚"]);
  assert.deepEqual(
    memory.detected.detectedHonorifics.map(({ original, mapped, type }) => ({ original, mapped, type })),
    [
      { original: "爹地", mapped: "Daddy", type: "kinship" },
      { original: "爸爸", mapped: "Cha", type: "kinship" },
      { original: "妈妈", mapped: "Mẹ", type: "kinship" },
      { original: "老妈", mapped: "mẹ", type: "kinship" }
    ]
  );

  const legacy: Story = {
    id: "kinship-legacy", name: "Truyện", genre: "modern", pronoun: "auto", customPronoun: "",
    characters: [
      wan,
      { original: "Charlie", mapped: "Sếp Charlie", role: "Trưởng phòng" },
      { original: "爹地", mapped: "Daddy", role: "Cha", note: "Lời gọi thân mật", source: "auto" },
      { original: "妈妈", mapped: "Mẹ", role: "Mẹ", source: "auto" },
      { original: "某尊者", mapped: "Tôn giả", role: "Danh xưng" }
    ],
    characterRelationships: [
      { id: "r1", personA: wan.mapped, personB: "Daddy", aToB: "con - daddy" }
    ]
  };
  const cleaned = separateStoryItems(legacy);
  assert.deepEqual(cleaned.characters.map(({ original }) => original), ["林晚", "Charlie", "某尊者"]);
  assert.deepEqual(cleaned.honorificTerms?.map(({ original, mapped, type }) => ({ original, mapped, type })), [
    { original: "爹地", mapped: "Daddy", type: "kinship" },
    { original: "妈妈", mapped: "Mẹ", type: "kinship" }
  ]);
  assert.deepEqual(cleaned.characterRelationships, []);
  assert.equal(cleaned.honorificTerms?.[0].note, "Lời gọi thân mật");

  const manualMoved = moveCharacterToHonorific(cleaned, cleaned.characters[2], "honorific");
  assert.deepEqual(manualMoved.characters.map(({ original }) => original), ["林晚", "Charlie"]);
  assert.equal(manualMoved.honorificTerms?.some((h) => h.original === "某尊者" && h.type === "honorific"), true);
});

test("reloading preserves confirmed character names that look like honorifics", () => {
  const hero: CharacterName = {
    original: "王凯", mapped: "King", aliases: ["阿凯"], thirdPerson: "anh ấy", note: "Biệt hiệu đã chốt", source: "manual"
  };
  const story: Story = {
    id: "confirmed", name: "Truyện", genre: "modern", pronoun: "auto", customPronoun: "",
    characters: [hero, wan], recentCharacters: [hero.original],
    characterRelationships: [
      { id: "r1", personA: "King", personB: "Lâm Vãn", aToB: "tôi - cậu", bToA: "tớ - anh", source: "manual" }
    ]
  };
  const [loaded] = normalizeStoryData([story]);
  assert.deepEqual(loaded.characters[0], hero);
  assert.deepEqual(loaded.recentCharacters, [hero.original]);
  assert.equal(loaded.characterRelationships?.[0].personAOriginal, hero.original);
  assert.equal(loaded.characterRelationships?.[0].bToA, "tớ - anh");
  assert.deepEqual(loaded.honorificTerms || [], []);

  const memory = createTranslationMemory({
    characterNames: loaded.characters, honorificTerms: loaded.honorificTerms || [],
    characterRelationships: loaded.characterRelationships || []
  });
  memory.learn({
    detectedCharacters: [{ original: "王凯", mapped: "Sếp" }],
    detectedHonorifics: [{ original: "王凯", mapped: "Sếp", type: "honorific" }]
  }, "王凯向林晚打招呼。", "Sếp chào Lâm Vãn.");
  assert.deepEqual(memory.detected.detectedHonorifics, []);
  assert.match(memory.prompt("阿凯笑了。"), /"mapped":"King"/);
});

test("duplicate character detection catches nicknames, titles, diacritics and avoids false positives", () => {
  const nickFirst: CharacterName = { original: "阿晚", mapped: "A Vãn" };
  const fullWan: CharacterName = { original: "林晚", mapped: "Lâm Vãn", role: "Nữ chính" };
  const redupWan: CharacterName = { original: "晚晚", mapped: "Vãn Vãn" };
  const missLin: CharacterName = { original: "林小姐", mapped: "Lâm tiểu thư" };
  const otherLin: CharacterName = { original: "林强", mapped: "Lâm Cường" };
  const bossLu: CharacterName = { original: "陆总", mapped: "Lục Tổng" };
  const tradLu: CharacterName = { original: "陸沉", mapped: "Lục Thầm" };
  const charlieA: CharacterName = { original: "Charlie", mapped: "Charlie" };
  const charlieB: CharacterName = { original: "查理", mapped: "Sếp Charlie" };
  const noDiacritics: CharacterName = { original: "林晚 ", mapped: "Lam Van" };
  const extra1: CharacterName = { original: "路人1", mapped: "Người qua đường 1" };
  const extra2: CharacterName = { original: "路人2", mapped: "Người qua đường 2" };
  const sib1: CharacterName = { original: "林大宝", mapped: "Lâm Đại Bảo" };
  const sib2: CharacterName = { original: "林二宝", mapped: "Lâm Nhị Bảo" };

  const pairs = detectMergeSuggestions([
    nickFirst, fullWan, redupWan, missLin, otherLin, chen, bossLu, tradLu,
    charlieA, charlieB, noDiacritics, extra1, extra2, sib1, sib2
  ]);

  const hasPair = (a: CharacterName, b: CharacterName) =>
    pairs.some((p) => (p.charA === a && p.charB === b) || (p.charA === b && p.charB === a));

  assert.equal(hasPair(nickFirst, fullWan), true);
  assert.equal(hasPair(redupWan, fullWan), true);
  assert.equal(hasPair(missLin, fullWan), true);
  assert.equal(hasPair(bossLu, chen), true);
  assert.equal(hasPair(tradLu, chen), true);
  assert.equal(hasPair(charlieA, charlieB), true);
  assert.equal(hasPair(noDiacritics, fullWan), true);

  // Guard against false positives
  assert.equal(hasPair(fullWan, otherLin), false);
  assert.equal(hasPair(extra1, extra2), false);
  assert.equal(hasPair(sib1, sib2), false);

  // Smart default keep prefers canonical full name over nickname even when nickname comes first
  const nickPair = pairs.find((p) => (p.charA === nickFirst && p.charB === fullWan) || (p.charA === fullWan && p.charB === nickFirst))!;
  assert.equal(suggestedMerge(nickPair).keep, fullWan);
});

