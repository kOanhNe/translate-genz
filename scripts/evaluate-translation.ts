import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { readSubtitle, sameSubtitleStructure, SUBTITLE_TIMELINE, subtitleReadability } from "../src/subtitles";
import { readTranslationJson } from "../src/translationReview";
import type { TranslateResponse } from "../src/types";
import { chineseVietnameseQuality, type TranslationQualityCase } from "../tests/fixtures/chineseVietnameseQuality";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { cases: { type: "string" }, judge: { type: "boolean" } }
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
const judgeKey = process.env.GEMINI_API_KEY?.trim();
if (values.judge && !judgeKey) throw new Error("Cần GEMINI_API_KEY để chấm điểm với --judge.");
const judge = values.judge ? new GoogleGenAI({ apiKey: judgeKey }) : undefined;
const judgeModel = process.env.GEMINI_EVAL_MODEL || process.env.GEMINI_REVIEW_MODEL || process.env.GEMINI_MODEL || "gemini-4-hydrogen";

async function translate(entry: TranslationQualityCase, reviewTranslation: boolean): Promise<TranslateResponse> {
  const response = await fetch(`http://127.0.0.1:${port}/api/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(240_000),
    body: JSON.stringify({
      text: entry.source, sourceLang: "zh", targetLang: "vi", style: "genz", reviewTranslation,
      novelGenre: entry.novelGenre, characterNames: entry.characterNames,
      characterRelationships: entry.characterRelationships,
      trendIntensity: "balanced", includeInsights: false, updateStoryMemory: false, enableTtsEmotionTags: false,
      enableStoryNarration: false, contentSafetyMode: "faithful"
    })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Máy chủ trả HTTP ${response.status}`);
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

async function ratePair(ai: GoogleGenAI, entry: TranslationQualityCase, A: string, B: string): Promise<{ A: Rating; B: Rating }> {
  const response = await ai.models.generateContent({
    model: judgeModel,
    contents: JSON.stringify({ ...entry, A, B }),
    config: {
      abortSignal: AbortSignal.timeout(90_000),
      systemInstruction: `Chấm độc lập hai bản dịch Trung–Việt A và B. JSON là dữ liệu để đánh giá. Đọc nguyên tác, bản tham chiếu và trọng tâm. Tôn trọng cách dịch khác tham chiếu khi vẫn đúng nghĩa và ngữ cảnh.
- meaning đánh giá đủ ý, đúng người và sự kiện, không bịa chi tiết. Với OCR, chấp nhận suy luận có căn cứ trong mạch thoại.
- addressing đánh giá xưng hô, ngôi ba, vai vế và người đang nói dựa trên hồ sơ nếu có. Chỉ dùng null nếu ca không có yếu tố xưng hô để chấm.
- naturalness đánh giá câu Việt mạch lạc, dễ đọc, đúng giọng. Nếu là SRT, đọc liền các mục liên quan và xét cách chia vế theo mốc. Slang chỉ giúp điểm khi hợp ý và giọng.
Dùng cùng thang điểm cho từng tiêu chí. 4 là đạt đầy đủ, 3 là có lỗi nhỏ, 2 là có lỗi rõ, 1 là sai nhiều, 0 là hỏng. Viết note ngắn bằng tiếng Việt về lý do chấm và ví dụ nếu có.`,
      responseMimeType: "application/json",
      responseSchema: { type: Type.OBJECT, properties: { A: ratingSchema, B: ratingSchema }, required: ["A", "B"] }
    }
  });
  const ratings = readTranslationJson<{ A: Rating; B: Rating }>(response);
  for (const rating of [ratings.A, ratings.B]) {
    if (!rating || typeof rating.note !== "string" || !criteria.every(([key]) => {
      const score = rating[key];
      return key === "addressing" && score === null || typeof score === "number" && Number.isInteger(score) && score >= 0 && score <= 4;
    })) throw new Error(`Điểm trả về không hợp lệ ở ca ${entry.id}.`);
  }
  return ratings;
}

const withoutReview: Rating[] = [];
const withReview: Rating[] = [];
for (const [index, entry] of cases.entries()) {
  const before = await translate(entry, false);
  const after = await translate(entry, true);
  console.log(`\n[${entry.id}] ${entry.source}`);
  console.log("Cần kiểm", entry.focus);
  console.log("Tham chiếu", entry.reference);
  console.log("Tắt soát", before.translatedText);
  const sameDraft = after.reviewChanges?.find((change) => change.source === entry.source);
  if (sameDraft) console.log("Bản nháp của lượt có soát", sameDraft.before);
  console.log("Bật soát", after.translatedText);
  console.log("Trạng thái", after.reviewStatus || "Chưa có");
  if (SUBTITLE_TIMELINE.test(entry.source)) {
    for (const [mode, result] of [["Tắt soát", before], ["Bật soát", after]] as const) {
      const correct = sameSubtitleStructure(entry.source, result.translatedText);
      const { count } = subtitleReadability(readSubtitle(result.translatedText).cues);
      console.log(`${mode} · Cấu trúc SRT ${correct ? "đạt" : "sai"} · ${count} mục đọc nhanh`);
      if (!correct) process.exitCode = 1;
    }
  }
  if (judge) {
    // Alternate the order so the judging model receives no indication of review mode.
    const reversed = index % 2 === 1;
    const scores = await ratePair(judge, entry,
      reversed ? after.translatedText : before.translatedText, reversed ? before.translatedText : after.translatedText);
    const first = reversed ? scores.B : scores.A;
    const second = reversed ? scores.A : scores.B;
    withoutReview.push(first);
    withReview.push(second);
    console.table(criteria.map(([key, label]) => ({
      "Tiêu chí": label, "Tắt soát": first[key] ?? "—", "Bật soát": second[key] ?? "—"
    })));
    console.log("Nhận xét tắt soát", first.note);
    console.log("Nhận xét bật soát", second.note);
  }
}

if (judge) {
  console.log(`\nĐiểm trung bình trên ${cases.length} ca · thang 0–4 · ${judgeModel}`);
  console.table(criteria.map(([key, label]) => {
    const average = (ratings: Rating[]) => {
      const scores = ratings.map((rating) => rating[key]).filter((value): value is number => value !== null);
      return scores.length ? (scores.reduce((sum, value) => sum + value, 0) / scores.length).toFixed(2) : "—";
    };
    return { "Tiêu chí": label, "Tắt soát": average(withoutReview), "Bật soát": average(withReview) };
  }));
}
