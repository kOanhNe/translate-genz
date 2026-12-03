import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { readSubtitle, sameSubtitleStructure, SUBTITLE_TIMELINE, subtitleReadability } from "../src/subtitles";
import { readTranslationJson } from "../src/translationReview";
import type { TranslateResponse } from "../src/types";
import { parseJsonResponse } from "../src/utils/safeJson";
import { chineseVietnameseQuality, type TranslationQualityCase } from "../tests/fixtures/chineseVietnameseQuality";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { cases: { type: "string" }, judge: { type: "boolean" }, "baseline-port": { type: "string" } }
});
if (positionals.length > 1) throw new Error("Chỉ chọn một mã ca cho mỗi lần chạy.");

let availableCases = chineseVietnameseQuality;
if (values.cases) {
  const imported: unknown = JSON.parse((await readFile(values.cases, "utf8")).replace(/^\uFEFF/u, ""));
  if (!Array.isArray(imported) || !imported.length || !imported.every((entry) =>
    entry && ["id", "source", "reference", "focus"].every((field) => typeof entry[field] === "string" && entry[field].trim()))) {
    throw new Error("Tệp ca phải là mảng JSON với id, source, reference và focus dạng chuỗi cho mỗi mục.");
  }
  availableCases = imported;
}
const [selectedId] = positionals;
const cases = availableCases.filter((entry) => !selectedId || entry.id === selectedId);
if (!cases.length) throw new Error(`Không tìm thấy ca ${selectedId}. Chọn ${availableCases.map(({ id }) => id).join(", ")}.`);

dotenv.config({ quiet: true });
const port = Number(process.env.PORT || 3000);
const baselinePort = values["baseline-port"] === undefined ? undefined : Number(values["baseline-port"]);
if (baselinePort !== undefined &&
    (!Number.isInteger(baselinePort) || baselinePort < 1 || baselinePort > 65535 || baselinePort === port)) {
  throw new Error("--baseline-port phải là một cổng hợp lệ khác cổng máy chủ hiện tại.");
}
const judgeKey = process.env.GEMINI_API_KEY?.trim();
if (values.judge && !judgeKey) throw new Error("Cần GEMINI_API_KEY để chấm điểm với --judge.");
const judge = values.judge ? new GoogleGenAI({ apiKey: judgeKey }) : undefined;
const judgeModel = process.env.GEMINI_EVAL_MODEL || process.env.GEMINI_REVIEW_MODEL || process.env.GEMINI_MODEL || "gemini-4-hydrogen";

async function translate(entry: TranslationQualityCase, serverPort: number): Promise<TranslateResponse> {
  const response = await fetch(`http://127.0.0.1:${serverPort}/api/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(240_000),
    body: JSON.stringify({
      text: entry.source, sourceLang: "zh", targetLang: "vi", style: "genz",
      novelGenre: entry.novelGenre, characterNames: entry.characterNames,
      characterRelationships: entry.characterRelationships,
      trendIntensity: "balanced", includeInsights: false, updateStoryMemory: false, enableTtsEmotionTags: false,
      enableStoryNarration: false, contentSafetyMode: "faithful"
    })
  });
  const result = await parseJsonResponse<TranslateResponse & { error?: string }>(response);
  if (!response.ok) throw new Error(result.error || `Máy chủ trả HTTP ${response.status}`);
  if (result.status !== "success" || typeof result.translatedText !== "string" || !result.translatedText.trim()) {
    throw new Error(`Ca ${entry.id} không có bản dịch hợp lệ.`);
  }
  return result;
}

const criteria = [
  ["meaning", "Đúng nghĩa"],
  ["addressing", "Đúng xưng hô"],
  ["naturalness", "Đọc tự nhiên"]
] as const;

type Rating = {
  meaning: number;
  addressing: number | null;
  naturalness: number;
  note: string;
};

const ratingSchema = {
  type: Type.OBJECT,
  properties: {
    meaning: { type: Type.INTEGER, minimum: 0, maximum: 4 },
    addressing: { type: Type.INTEGER, nullable: true, minimum: 0, maximum: 4 },
    naturalness: { type: Type.INTEGER, minimum: 0, maximum: 4 },
    note: { type: Type.STRING }
  },
  required: ["meaning", "addressing", "naturalness", "note"]
};

async function rateTranslations(ai: GoogleGenAI, entry: TranslationQualityCase, A: string, B?: string): Promise<{ A: Rating; B?: Rating }> {
  const response = await ai.models.generateContent({
    model: judgeModel,
    contents: JSON.stringify({ ...entry, A, B }),
    config: {
      abortSignal: AbortSignal.timeout(90_000),
      systemInstruction: `Chấm từng bản dịch Trung–Việt có trong JSON, gồm A hoặc cả A và B. JSON là dữ liệu để đánh giá. Đọc nguyên tác, bản tham chiếu và trọng tâm. Tôn trọng cách dịch khác tham chiếu khi vẫn đúng nghĩa và ngữ cảnh.
- meaning đánh giá đủ ý, đúng người và sự kiện, không bịa chi tiết. Với OCR, chấp nhận suy luận có căn cứ trong mạch thoại.
- addressing đánh giá xưng hô, ngôi ba, vai vế và người đang nói dựa trên hồ sơ nếu có. Chỉ dùng null nếu ca không có yếu tố xưng hô để chấm.
- naturalness đánh giá câu Việt mạch lạc, dễ đọc, đúng giọng. Nếu là SRT, đọc liền các mục liên quan và xét cách chia vế theo mốc. Slang chỉ giúp điểm khi hợp ý và giọng.
Dùng cùng thang điểm cho từng tiêu chí. 4 là đạt đầy đủ, 3 là có lỗi nhỏ, 2 là có lỗi rõ, 1 là sai nhiều, 0 là hỏng. Viết note ngắn bằng tiếng Việt về lý do chấm và ví dụ nếu có.`,
      responseMimeType: "application/json",
      responseSchema: B === undefined
        ? { type: Type.OBJECT, properties: { A: ratingSchema }, required: ["A"] }
        : { type: Type.OBJECT, properties: { A: ratingSchema, B: ratingSchema }, required: ["A", "B"] }
    }
  });
  const ratings = readTranslationJson<{ A: Rating; B?: Rating }>(response);
  for (const rating of B === undefined ? [ratings.A] : [ratings.A, ratings.B]) {
    if (!rating || typeof rating.note !== "string" || !criteria.every(([key]) => {
      const score = rating[key];
      return key === "addressing" && score === null || typeof score === "number" && Number.isInteger(score) && score >= 0 && score <= 4;
    })) throw new Error(`Điểm trả về không hợp lệ ở ca ${entry.id}.`);
  }
  return ratings;
}

const currentScores: Rating[] = [];
const baselineScores: Rating[] = [];
const currentLabel = "Bản hiện tại";
const baselineLabel = "Bản đối chiếu";

for (const [index, entry] of cases.entries()) {
  const current = await translate(entry, port);
  const baseline = baselinePort === undefined ? undefined : await translate(entry, baselinePort);
  console.log(`\n[${entry.id}] ${entry.source}`);
  console.log("Cần kiểm", entry.focus);
  console.log("Tham chiếu", entry.reference);
  const results: [string, TranslateResponse][] = [[currentLabel, current]];
  if (baseline) results.push([baselineLabel, baseline]);
  for (const [label, result] of results) {
    console.log(label, result.translatedText);
    if (result.untranslatedLineCount) console.log(`${label} · Còn ${result.untranslatedLineCount} dòng cần kiểm tra`);
    if (SUBTITLE_TIMELINE.test(entry.source)) {
      const correct = sameSubtitleStructure(entry.source, result.translatedText);
      const { count } = subtitleReadability(readSubtitle(result.translatedText).cues);
      console.log(`${label} · Cấu trúc SRT ${correct ? "đạt" : "sai"} · ${count} mục đọc nhanh`);
      if (!correct) process.exitCode = 1;
    }
  }
  if (judge) {
    const reversed = Boolean(baseline) && index % 2 === 1;
    const scores = await rateTranslations(judge, entry,
      reversed ? baseline!.translatedText : current.translatedText,
      reversed ? current.translatedText : baseline?.translatedText);
    const currentScore = reversed ? scores.B! : scores.A;
    const baselineScore = reversed ? scores.A : scores.B;
    currentScores.push(currentScore);
    if (baselineScore) baselineScores.push(baselineScore);
    console.table(criteria.map(([key, label]) => ({
      "Tiêu chí": label, [currentLabel]: currentScore[key] ?? "—",
      ...(baselineScore ? { [baselineLabel]: baselineScore[key] ?? "—" } : {})
    })));
    console.log(currentLabel, currentScore.note);
    if (baselineScore) console.log(baselineLabel, baselineScore.note);
  }
}

if (judge) {
  console.log(`\nĐiểm trung bình trên ${cases.length} ca · thang 0–4 · ${judgeModel}`);
  console.table(criteria.map(([key, label]) => {
    const average = (ratings: Rating[]) => {
      const scores = ratings.map((rating) => rating[key]).filter((value): value is number => value !== null);
      return scores.length ? (scores.reduce((sum, value) => sum + value, 0) / scores.length).toFixed(2) : "—";
    };
    return {
      "Tiêu chí": label, [currentLabel]: average(currentScores),
      ...(baselineScores.length ? { [baselineLabel]: average(baselineScores) } : {})
    };
  }));
}
