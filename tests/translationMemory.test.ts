import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslationMemory, mergeStoryCharacterPairs, moveCharacterToStoryTerm, separateStoryItems } from "../src/translationMemory";
import { mergeDetectedCharacters, mergeDetectedRelationships, resolveRelationshipCharacters } from "../src/types";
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
