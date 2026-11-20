import type { TranslateResponse } from "../src/types";
import { chineseVietnameseQuality } from "../tests/fixtures/chineseVietnameseQuality";

const selectedId = process.argv[2];
const cases = chineseVietnameseQuality.filter((entry) => !selectedId || entry.id === selectedId);
if (!cases.length) throw new Error(`Không tìm thấy ca ${selectedId}. Chọn ${chineseVietnameseQuality.map(({ id }) => id).join(", ")}.`);
const port = Number(process.env.PORT || 3000);

async function translate(text: string, reviewTranslation: boolean): Promise<TranslateResponse> {
  const response = await fetch(`http://127.0.0.1:${port}/api/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({
      text, sourceLang: "zh", targetLang: "vi", style: "genz", reviewTranslation,
      trendIntensity: "balanced", includeInsights: false, updateStoryMemory: false, enableTtsEmotionTags: false
    })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Máy chủ trả HTTP ${response.status}`);
  return result;
}

for (const entry of cases) {
  const before = await translate(entry.source, false);
  const after = await translate(entry.source, true);
  console.log(`\n[${entry.id}] ${entry.source}`);
  console.log("Cần kiểm", entry.focus);
  console.log("Tham chiếu", entry.reference);
  console.log("Tắt soát", before.translatedText);
  const sameDraft = after.reviewChanges?.find((change) => change.source === entry.source);
  if (sameDraft) console.log("Bản nháp của lượt có soát", sameDraft.before);
  console.log("Bật soát", after.translatedText);
  console.log("Trạng thái", after.reviewStatus || "Chưa có");
}
