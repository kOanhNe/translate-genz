import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chineseGrammarHints, getReviewChanges, isCopiedChinese, readReviewedSubtitles, readReviewedText, readTranslationJson, TranslationOutputError
} from "../src/translationReview";
import { chineseVietnameseQuality } from "./fixtures/chineseVietnameseQuality";
import { contentToneInstruction, groundedSlang, trendPassages, trendToneInstruction } from "../src/translationTone";

const quantity = chineseVietnameseQuality.find(({ id }) => id === "quantity")!;

test("rejects partial Gemini output even when the JSON can be parsed", () => {
  assert.throws(() => readTranslationJson({
    text: '{"translatedText":"Anh ấy suýt"}',
    candidates: [{ finishReason: "MAX_TOKENS" }]
  }), TranslationOutputError);
  assert.throws(() => readTranslationJson({ text: "[]" }), TranslationOutputError);
});

test("reports an explicit provider block for input or generated output", () => {
  assert.throws(() => readTranslationJson({ promptFeedback: { blockReason: "SAFETY" } }), /Gemini đã chặn/);
  assert.throws(() => readTranslationJson({ candidates: [{ finishReason: "PROHIBITED_CONTENT" }] }), /Gemini đã chặn/);
});

test("grounds slang in the relevant line even when a serious scene is nearby", () => {
  const source = "护士正在医院抢救伤者。你又闯祸了，我真无语。";
  const passages = trendPassages(source);
  assert.deepEqual(passages, ["你又闯祸了，我真无语。"]);
  assert.match(groundedSlang(passages, false).join("\n"), /cạn lời/);
  assert.match(groundedSlang(passages, false).join("\n"), /báo thủ/);
  assert.deepEqual(groundedSlang(trendPassages("林晚在院子里吃瓜。"), false), []);
});

test("respects the selected trend intensity, setting and faithful wording", () => {
  const passages = trendPassages("你又反悔了？我真無語。");
  assert.match(groundedSlang(passages, false).join("\n"), /quay xe/);
  assert.doesNotMatch(groundedSlang(passages, true).join("\n"), /quay xe/);
  assert.match(groundedSlang(passages, true).join("\n"), /cạn lời/);
  assert.match(trendToneInstruction("genz", "off"), /Không chèn meme/);
  assert.match(trendToneInstruction("daily", "bold"), /Không chèn meme/);
  assert.match(contentToneInstruction("faithful"), /Viết đầy đủ nếu nguồn viết đầy đủ/);
  assert.match(contentToneInstruction("advertiser_safe"), /Dùng cách nói giảm/);
});

test("gives Gen Z several ways to keep the source joke without adding a duration", () => {
  const source = "他听完呆住了。你少阴阳怪气。又来这套土味情话？";
  const hints = groundedSlang(trendPassages(source), false).join("\n");
  assert.match(hints, /đứng hình/);
  assert.match(hints, /cà khịa/);
  assert.match(hints, /thả thính/);
  assert.doesNotMatch(hints, /\d+ giây|năm giây/);

  assert.match(trendToneInstruction("genz", "bold", "modern"), /tiếng lóng thịnh hành/);
  assert.match(trendToneInstruction("genz", "bold", "ancient"), /hợp thời đại/);
  assert.doesNotMatch(trendToneInstruction("genz", "off"), /điểm rơi|TikTok/);
  assert.deepEqual(groundedSlang(trendPassages("医生说他得了癌症，已经没救了。"), false), []);
  assert.deepEqual(groundedSlang(trendPassages("老六在研究八卦图。"), false), []);
});

test("a revision can repair a lost near-miss, quantity and borrowed-book detail", () => {
  const draft = "Anh ấy làm mất mấy cuốn sách.";
  assert.equal(readReviewedText({ accepted: false, revisedText: quantity.reference }, quantity.source, draft), quantity.reference);
  assert.equal(readReviewedText({ accepted: false, revisedText: draft }, quantity.source, draft), undefined);
});

test("prose editing keeps every source paragraph while allowing Vietnamese sentence breaks", () => {
  const example = chineseVietnameseQuality.find(({ id }) => id === "story-rhythm")!;
  const draft = example.reference.replace("\n\n", " ");
  assert.equal(readReviewedText({ accepted: true }, example.source, draft), undefined);
  assert.equal(readReviewedText({ accepted: false, revisedText: example.reference }, example.source, draft), example.reference);
});

test("recognizes copied Chinese without flagging a short original name", () => {
  assert.equal(isCopiedChinese(quantity.source, quantity.source.replace("。", "！")), true);
  assert.equal(isCopiedChinese("李明", "李明"), false);
  assert.equal(readReviewedText({ accepted: true }, quantity.source, quantity.source), undefined);
});

test("subtitle revisions replace only their line and retain formatting markers", () => {
  const lines = [
    { id: 0, source: "他快回来了。", draft: "Anh ấy sắp về rồi." },
    { id: 1, source: "<i>你不是早就知道了吗？</i>", draft: "<i>Anh chưa biết à?</i>" }
  ];
  const fixed = "<i>Chẳng phải anh đã biết từ lâu rồi sao?</i>";
  assert.deepEqual([...readReviewedSubtitles({ accepted: false, replacements: [{ id: 1, translatedText: fixed }] }, lines)!],
    [[0, lines[0].draft], [1, fixed]]);
  for (const replacements of [
    [{ id: 2, translatedText: fixed }],
    [{ id: 1, translatedText: "Chẳng phải anh đã biết từ lâu rồi sao?" }],
    [{ id: 1, translatedText: fixed }, { id: 1, translatedText: fixed }],
    [{ id: 1, translatedText: "<i>Chẳng phải\nanh đã biết sao?</i>" }]
  ]) {
    assert.equal(readReviewedSubtitles({ accepted: false, replacements }, lines), undefined);
  }
});

test("comparison excerpts must exist in the original, draft and corrected text", () => {
  const before = "Anh ấy mất sách.";
  const after = quantity.reference;
  assert.deepEqual(getReviewChanges({
    accepted: false,
    changes: [{ source: "Dữ liệu dựng thêm", before, after }]
  }, quantity.source, before, after), [{ source: quantity.source, before, after }]);
});

test("adds focused grammar cues for questions, near misses and traditional Chinese", () => {
  const question = chineseVietnameseQuality.find(({ id }) => id === "question")!;
  assert.match(chineseGrammarHints(question.source), /câu hỏi/);
  assert.match(chineseGrammarHints(quantity.source), /suýt xảy ra/);
  assert.match(chineseGrammarHints("不是答應過我嗎？"), /câu hỏi/);
  assert.equal(chineseGrammarHints("你好。"), "");
});
