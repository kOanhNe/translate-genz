import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chineseGrammarHints, getReviewChanges, isCopiedChinese, readReviewedSubtitles, readReviewedText, readTranslationJson, TranslationOutputError
} from "../src/translationReview";
import { chineseVietnameseQuality } from "./fixtures/chineseVietnameseQuality";

const quantity = chineseVietnameseQuality.find(({ id }) => id === "quantity")!;

test("rejects partial Gemini output even when the JSON can be parsed", () => {
  assert.throws(() => readTranslationJson({
    text: '{"translatedText":"Anh ấy suýt"}',
    candidates: [{ finishReason: "MAX_TOKENS" }]
  }), TranslationOutputError);
  assert.throws(() => readTranslationJson({ text: "[]" }), TranslationOutputError);
});

test("a revision can repair a lost near-miss, quantity and borrowed-book detail", () => {
  const draft = "Anh ấy làm mất mấy cuốn sách.";
  assert.equal(readReviewedText({ accepted: false, revisedText: quantity.reference }, quantity.source, draft), quantity.reference);
  assert.equal(readReviewedText({ accepted: false, revisedText: draft }, quantity.source, draft), undefined);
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
