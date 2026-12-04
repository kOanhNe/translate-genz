import assert from "node:assert/strict";
import { test } from "node:test";
import { Type } from "@google/genai";
import {
  chineseGrammarHints, chineseNaturalTermHints, findResidualHan, getReviewChanges, hasResidualHan, isCopiedChinese, readReviewedSubtitles, readReviewedText, readTranslationJson, TranslationOutputError
} from "../src/translationReview";
import { chineseVietnameseQuality } from "./fixtures/chineseVietnameseQuality";
import { contentToneInstruction, groundedSlang, trendPassages, trendToneInstruction } from "../src/translationTone";
import { planSubtitleChunks, readSubtitle, sameSubtitleStructure, subtitleChunkInput, subtitleDialogue, subtitleReadability, subtitleRequests } from "../src/subtitles";
import { ApiResponseFormatError, parseJsonResponse } from "../src/utils/safeJson";
import { classifyGeminiFailure, GeminiModelsUnavailable } from "../src/geminiRetry";
import { generateOpenAITranslation } from "../src/openaiTranslation";
import { requestStudioTranslation, TranslationApiError } from "../src/services/translationClient";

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

const openAIRequest = {
  apiKey: "test-key",
  model: "gpt-6-luna",
  contents: "我差点忘了。",
  instructions: "Dịch sang tiếng Việt.",
  schema: {
    type: Type.OBJECT,
    properties: { translatedText: { type: Type.STRING }, note: { type: Type.STRING } },
    required: ["translatedText"]
  }
};

test("OpenAI uses a strict translation schema and reads text from the Responses API message", async (t) => {
  const text = '{"translatedText":"Ta suýt quên mất.","note":null}';
  const fetch = t.mock.method(globalThis, "fetch", async (_url: string, _init: RequestInit) =>
    Response.json({ status: "completed", output: [
      { type: "reasoning" },
      { type: "message", content: [{ type: "output_text", text }] }
    ] })
  );
  assert.deepEqual(await generateOpenAITranslation({
    ...openAIRequest, signal: new AbortController().signal
  }), { text });
  const [, init] = fetch.mock.calls[0].arguments;
  const body = JSON.parse(String(init.body));
  assert.equal(body.model, openAIRequest.model);
  assert.equal(body.input, openAIRequest.contents);
  assert.equal(body.instructions, openAIRequest.instructions);
  assert.equal(body.store, false);
  assert.deepEqual(body.text.format.schema, {
    type: "object",
    properties: {
      translatedText: { type: "string" },
      note: { anyOf: [{ type: "string" }, { type: "null" }] }
    },
    required: ["translatedText", "note"],
    additionalProperties: false
  });
});

test("OpenAI refusal and exhausted billing do not look like retryable rate limits", async (t) => {
  const request = { ...openAIRequest, signal: new AbortController().signal };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({
    status: "completed",
    output: [{ type: "message", content: [{ type: "refusal", refusal: "Cannot translate" }] }]
  }));
  await assert.rejects(generateOpenAITranslation(request), /OpenAI đã chặn/);
  fetch.mock.mockImplementationOnce(async () => Response.json({
    error: { code: "insufficient_quota" }
  }, { status: 429 }));
  await assert.rejects(generateOpenAITranslation(request), { status: 502, code: "OPENAI_QUOTA" });
});

test("OpenAI distinguishes exhausted credits and spending caps from transient 429s", async (t) => {
  const request = { ...openAIRequest, signal: new AbortController().signal };
  const provider = t.mock.method(globalThis, "fetch", async () => Response.json({
    error: { type: "insufficient_quota", code: "credit_balance_exhausted" }
  }, { status: 429 }));
  await assert.rejects(generateOpenAITranslation(request), {
    status: 502, code: "OPENAI_QUOTA", message: /Số dư OpenAI API đã hết/
  });
  for (const [code, message] of [
    ["api_key_spend_limit_exceeded", /Khóa OpenAI/],
    ["project_spend_limit_exceeded", /Dự án OpenAI/],
    ["organization_spend_limit_exceeded", /Tổ chức OpenAI/],
    ["organization_usage_limit_exceeded", /hạn mức sử dụng/]
  ] as const) {
    provider.mock.mockImplementationOnce(async () => Response.json({
      error: { code, type: "insufficient_quota" }
    }, { status: 429, headers: { "retry-after": "10" } }));
    await assert.rejects(generateOpenAITranslation(request), { status: 502, code: "OPENAI_QUOTA", message, retryAfter: undefined });
  }
});

test("OpenAI uses Retry-After and the reset time for an exhausted project token limit", async (t) => {
  const request = { ...openAIRequest, signal: new AbortController().signal };
  const headers = {
    "x-ratelimit-remaining-requests": "20",
    "x-ratelimit-remaining-project-tokens": "0",
    "x-ratelimit-reset-requests": "6m0s",
    "x-ratelimit-reset-project-tokens": "1m2s250ms"
  };
  const provider = t.mock.method(globalThis, "fetch", async () => Response.json({
    error: { code: "rate_limit_exceeded" }
  }, { status: 429, headers }));
  await assert.rejects(generateOpenAITranslation(request), { status: 429, code: "OPENAI_RATE_LIMIT", retryAfter: 63 });
  provider.mock.mockImplementationOnce(async () => Response.json({
    error: { code: "slow_down" }
  }, { status: 429, headers: { ...headers, "retry-after": "17" } }));
  await assert.rejects(generateOpenAITranslation(request), { status: 429, code: "OPENAI_RATE_LIMIT", retryAfter: 17 });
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

test("keeps a sentence spanning subtitle cues in one request near the chunk boundary", () => {
  const example = chineseVietnameseQuality.find(({ id }) => id === "srt-continuation")!;
  const earlier = "40\n00:00:09,100 --> 00:00:12,000\n他说完了。\n\n";
  const { cues } = readSubtitle(earlier + example.source);
  const chunks = planSubtitleChunks(cues, 2);
  assert.deepEqual(chunks.map(({ lineCount }) => lineCount), [1, 2]);
  const { prompt, source } = subtitleChunkInput(chunks[1], "zh");
  assert.deepEqual(prompt.continuations, [{ ids: [0, 1], source: "我不是不想去，只是答应了妈妈今天留下。" }]);
  assert.deepEqual(prompt.lines.map(({ cue, durationMs }) => [cue, durationMs]), [[2, 1500], [3, 3000]]);
  assert.match(chineseGrammarHints(source), /Giữ phạm vi/);
});

test("keeps a split question together without joining the reply to the same sentence", () => {
  const example = chineseVietnameseQuality.find(({ id }) => id === "srt-speaker-boundary")!;
  const { parts, cues } = readSubtitle(example.source.replaceAll("\n", "\r\n"));
  const { prompt } = subtitleChunkInput(planSubtitleChunks(cues)[0], "zh");
  assert.deepEqual(prompt.continuations.map(({ ids }) => ids), [[0, 1]]);
  const reference = readSubtitle(example.reference.replaceAll("\n", "\r\n"));
  cues.forEach((cue, index) => cue.lines.forEach(({ index: lineIndex }, line) => {
    parts[lineIndex] = reference.cues[index].lines[line].text;
  }));
  assert.equal(parts.join(""), example.reference.replaceAll("\n", "\r\n"));
  assert(sameSubtitleStructure(example.source, example.reference));
  assert(!sameSubtitleStructure(example.source, example.reference.replace("00:00:16,500", "00:00:16,501")));
  assert(!sameSubtitleStructure(example.source, example.reference.replace("\n\n10\n", "\n10\n")));
});

test("leaves VTT metadata alone and flags cue reading speed without changing its text", () => {
  const text = "WEBVTT\n\nNOTE Ghi chú\n00:01.000 --> 00:02.000\nKhông dịch\n\n"
    + "chapter-1\n00:03.000 --> 00:04.000 align:start\n<i>abcdefghijklmnopqr</i>\n\n"
    + "00:04.000 --> 00:07.000\n<i>abcdefghijklmnopqr</i>\n";
  const { cues, parts } = readSubtitle(text);
  assert.equal(cues.length, 2);
  assert.deepEqual(subtitleReadability(cues), {
    count: 1, examples: [{ label: "1", start: "00:03.000", charactersPerSecond: 18 }]
  });
  assert.equal(parts.join(""), text);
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

test("detects even a single leftover Chinese or obfuscated Hangul character in Vietnamese output while respecting allowed glossary tokens", () => {
  const leaked = "Cô đẹp thật sự. Gương mặt nhỏ bằng bàn tay, làn da trắng đến mức透 quang.";
  assert.deepEqual(findResidualHan(leaked), ["透"]);
  assert.equal(hasResidualHan(leaked), true);
  assert.deepEqual(findResidualHan("Ngày mai 놖 đưa anh ấy đi."), ["놖"]);
  assert.equal(hasResidualHan("Cô đẹp thật sự. Làn da trắng đến mức trong suốt."), false);
  assert.equal(hasResidualHan("Tấm bia khắc chữ 道 cổ.", ["道"]), false);
  assert.deepEqual(findResidualHan(subtitleDialogue("<v 王凯>Da trắng đến mức透 quang.</v>")), ["透"]);
  assert.equal(hasResidualHan(subtitleDialogue("<v 王凯>Da trắng đến mức trong suốt.</v>")), false);
});

test("injects natural Vietnamese anti-calque hints for opaque Chinese compound terms like 黑戶", () => {
  const hints = chineseNaturalTermHints("系統，놖明꽭帶他去哪找工作啊？꾨其他現在還是個黑戶，應該不好找吧");
  assert.match(hints, /không có thân phận hợp pháp/);
  assert.match(hints, /KHÔNG dịch 'hộ đen'/);
  assert.equal(chineseNaturalTermHints("今天天气不错。"), "");
});

test("only accepts JSON objects from the API and keeps gateway errors retryable", async () => {
  for (const value of ["null", "[]", "42", '"kết quả"']) {
    await assert.rejects(parseJsonResponse(new Response(value, { status: 200 })),
      (error) => error instanceof ApiResponseFormatError && !error.retryable);
  }
  await assert.rejects(parseJsonResponse(new Response("<!doctype html><html></html>", { status: 503 })),
    (error) => error instanceof ApiResponseFormatError && error.retryable && error.status === 503);
  await assert.rejects(parseJsonResponse(new Response("<!doctype html><html></html>", { status: 200 })),
    (error) => error instanceof ApiResponseFormatError && error.html && error.status === 200);
  assert.deepEqual(await parseJsonResponse(new Response('{"status":"success"}')), { status: "success" });
});

test("classifies Gemini quota and model errors from the provider status and retry details", () => {
  const quota = (details: object[], message = "Limit reached") => ({
    status: 429,
    message: JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message, details } })
  });
  assert.deepEqual(classifyGeminiFailure(quota([{ retryDelay: "75.25s" }], "limit: 20")), {
    kind: "quota", status: 429, cooldownSeconds: 75.25
  });
  assert.equal(classifyGeminiFailure(quota([{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel" }] }]))?.kind, "daily-quota");
  assert.equal(classifyGeminiFailure({ status: 404, message: "Model not found" })?.kind, "missing-model");
  assert.equal(classifyGeminiFailure({ status: 403, message: "quota exceeded" }), undefined);
  assert.equal(classifyGeminiFailure({ status: 504, message: "Deadline exceeded" })?.kind, "timeout");
  assert.equal(classifyGeminiFailure(new Error("fetch failed", { cause: { code: "ECONNRESET" } }))?.kind, "network");
});

test("returns the earliest temporary cooldown and treats daily quota as nonretryable", () => {
  const now = 10_000;
  const limited = new GeminiModelsUnavailable([
    { kind: "missing-model", until: now + 900_000 },
    { kind: "quota", until: now + 75_250 },
    { kind: "busy", until: now + 80_000 }
  ], now);
  assert.deepEqual([limited.status, limited.code, limited.retryAfter], [429, "RESOURCE_EXHAUSTED", 76]);
  const daily = new GeminiModelsUnavailable([{ kind: "daily-quota", until: now + 3600_000 }], now);
  assert.deepEqual([daily.status, daily.code, daily.retryAfter], [429, "GEMINI_DAILY_QUOTA", undefined]);
});

test("packs long subtitle requests separately with the original subtitle positions", () => {
  const filler = Array.from({ length: 69 }, (_, index) =>
    `${index + 1}\r\n00:00:00,000 --> 00:00:01,000\r\n她说完了。\r\n\r\n`).join("");
  const source = "\uFEFF" + filler +
    "70\r\n00:10:54,966 --> 00:10:58,33\r\n我不是不想去，\r\n\r\n" +
    "71\r\n00:10:58,330 --> 00:11:00,699\r\n只是答应了妈妈今天留下。\r\n";
  const plan = subtitleRequests(source)!;
  assert.deepEqual(plan.batches.map(({ lines }) => lines.length), [69, 2]);
  assert.match(plan.batches[1].text, /00:10:54,966 --> 00:10:58,33\n/);
  assert.deepEqual(planSubtitleChunks(readSubtitle(plan.batches[1].text).cues).map(({ groups }) => groups.map((group) => group.length)), [[2]]);
  assert.equal(plan.parts.join(""), source);
  assert.equal(source.includes(plan.parts[plan.batches[1].lines[1].index]), true);
});

const subtitleRequest = {
  translationModel: "openai:gpt-6-luna" as const,
  characterNames: [],
  honorificTerms: [],
  characterRelationships: [],
  glossary: [],
  recentCharacters: [],
  includeInsights: false,
  updateStoryMemory: false
};

test("a temporary API failure retries only the failed subtitle batch and keeps the original timeline", async (t) => {
  const firstBatch = Array.from({ length: 70 }, (_, index) =>
    `${index + 1}\r\n00:00:01,000 --> 00:00:02,000\r\n她说完了。\r\n\r\n`
  ).join("");
  const source = "\uFEFF" + firstBatch + "71\r\n00:05:24,966 --> 00:05:27,66\r\n<i>绵绵今晚想陪谁？</i>\r\n";
  const expected = source.replaceAll("她说完了。", "Nàng nói xong rồi.").replace("绵绵今晚想陪谁？", "Tối nay Miên Miên muốn ở bên ai?");
  const requested: string[] = [];
  const waits: [number, number, number][] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const { text } = JSON.parse(String(init.body));
    requested.push(text);
    if (requested.length === 2) {
      return Response.json({ code: "OPENAI_RATE_LIMIT", httpStatus: 429, retryAfter: 1 });
    }
    return Response.json({
      status: "success",
      translatedText: text.replaceAll("她说完了。", "Nàng nói xong rồi.").replace("绵绵今晚想陪谁？", "Tối nay Miên Miên muốn ở bên ai?")
    });
  });
  const { data } = await requestStudioTranslation(
    { ...subtitleRequest, text: source },
    new AbortController().signal,
    (part, total, retry) => { if (retry) waits.push([part, total, retry.seconds]); }
  );
  assert.equal(data.translatedText, expected);
  assert.deepEqual(waits, [[2, 2, 1]]);
  const [first, second] = subtitleRequests(source)!.batches;
  assert.deepEqual(requested, [first.text, second.text, second.text]);
});

test("stopping during an OpenAI retry wait cancels the pending request", async (t) => {
  const controller = new AbortController();
  const provider = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ code: "OPENAI_RATE_LIMIT", retryAfter: 1 }, { status: 429 })
  );
  await assert.rejects(requestStudioTranslation(
    { ...subtitleRequest, text: "我们再等等吧。" },
    controller.signal,
    (_part, _total, retry) => { if (retry) controller.abort(); }
  ), { name: "AbortError" });
  assert.equal(provider.mock.callCount(), 1);
});

test("a hosted preview preserves Gemini daily quota in a JSON response without retrying", async (t) => {
  const error = "Gemini báo hết hạn ngạch ngày.";
  const api = t.mock.method(globalThis, "fetch", async () => Response.json({
    error, code: "GEMINI_DAILY_QUOTA", httpStatus: 429
  }));
  await assert.rejects(requestStudioTranslation(
    { ...subtitleRequest, text: "我明天回来。", translationModel: "auto" },
    new AbortController().signal,
    () => {}
  ), (failure) => failure instanceof TranslationApiError && failure.status === 429 && failure.message === error);
  assert.equal(api.mock.callCount(), 1);
});

test("a second gateway HTML response keeps its actual status and reduced retry scope", async (t) => {
  const api = t.mock.method(globalThis, "fetch", async () => new Response("<!doctype html><html>Preview unavailable</html>", {
    status: 503, headers: { "content-type": "text/html", "retry-after": "1" }
  }));
  const waits: number[] = [];
  await assert.rejects(requestStudioTranslation(
    { ...subtitleRequest, text: "我明天回来。", translationModel: "auto" },
    new AbortController().signal,
    (_part, _total, retry) => { if (retry) waits.push(retry.seconds); }
  ), { status: 503, message: /API trả về trang HTML \(HTTP 503\)/ });
  assert.deepEqual(waits, [1]);
  assert.equal(api.mock.callCount(), 2);
});

