import type { ContentSafetyMode, StyleType, TrendIntensity } from "./types";

const SERIOUS_CONTEXT = /(?:bi thương|hy sinh|qua đời|tử vong|thiệt mạng|tai nạn|cấp cứu|bị thương|thương tích|bệnh nặng|tang lễ|người chết|thi thể|xác chết|giết người|bị giết|\b(?:mourn|death|died|killed|funeral|fatal|murder|emergency)\b|死亡|[牺犧]牲|去世|[抢搶]救|重[伤傷]|[葬丧喪][礼禮]|病危|[遗遺]体)/iu;

export function allowsTrends(style: StyleType): boolean {
  return style === "genz" || style === "genz_us" || style === "cheeky_serious";
}

export function trendToneInstruction(style: StyleType, intensity: TrendIntensity): string {
  const guide = intensity === "off" || !allowsTrends(style)
    ? "Chuyển sắc thái bằng cách diễn đạt thông thường. Không chèn meme hay câu nói theo trend."
    : intensity === "light"
      ? "Dùng một điểm nhấn khẩu ngữ đúng chỗ khi nguyên tác có sắc thái tương ứng."
      : intensity === "bold"
        ? "Ưu tiên slang hoặc câu trend tương đương ở các lượt thoại có chất hài, cà khịa hay trêu chọc. Đổi cách nói nếu có nhiều lượt thoại cùng sắc thái."
        : "Ưu tiên cách nói trẻ, có duyên ở câu thoại đã rõ nghĩa và có tín hiệu hợp giọng. Giữ điểm nhấn đó khi soát.";
  return `\n[ĐỘ BẮT TREND] ${guide}\n`;
}

export function trendPassages(source: string): string[] {
  return source.split(/(?<=[。！？?!；;])|[\r\n]+/u)
    .map((part) => part.trim())
    .filter((part) => part && !SERIOUS_CONTEXT.test(part));
}

const DIALOGUE_CUES = [
  { pattern: /[无無][语語](?!凝[噎咽])|(?:我|真)(?:都)?服了/u, meaning: "cạn lời hoặc đến chịu", use: "bất lực hoặc ngán ngẩm. Giữ cách nói khen nếu 服了 biểu thị khâm phục.", periodSafe: true },
  { pattern: /(?:尴尬|尷尬|[丢丟][脸臉]|[丢丟]死人)[^。！？]{0,24}(?:地[缝縫]|钻|鑽|死)|(?:地[缝縫][^。！？]{0,16}[钻鑽])/u, meaning: "quê muốn độn thổ", use: "xấu hổ đến mức chỉ muốn biến mất.", periodSafe: true },
  { pattern: /改口|反悔|[变變]卦/u, meaning: "quay xe", use: "đổi ý hoặc lật lời. Giữ rõ quyết định đã thay đổi." },
  { pattern: /[闯闖][祸禍]精|(?:又|[总總]是|天天)[^。！？]{0,10}(?:[闯闖][祸禍]|惹麻[烦煩])/u, meaning: "báo thủ", use: "trêu người hay gây rắc rối. Giữ rõ việc người đó đã làm." },
  { pattern: /吃瓜群[众眾]|围观吃瓜|圍觀吃瓜|吃瓜[^。！？]{0,15}(?:八卦|[热熱][闹鬧]|爆料)/u, meaning: "hóng biến hoặc hóng drama", use: "hóng chuyện của người khác." },
  { pattern: /算我一[个個]|[带帶]我一[个個]/u, meaning: "+1 máy hoặc cho tôi ké với", use: "một người xin nhập hội hoặc tham gia cùng." },
];

export function groundedSlang(passages: string[], periodSetting: boolean): string[] {
  return DIALOGUE_CUES.flatMap(({ pattern, meaning, use, periodSafe }) => {
    if (periodSetting && !periodSafe) return [];
    const cue = passages.find((passage) => pattern.test(passage))?.match(pattern)?.[0];
    return cue ? [`“${cue}” → ${meaning} khi ngữ cảnh là ${use}`] : [];
  });
}

export function contentToneInstruction(mode: ContentSafetyMode): string {
  if (mode === "advertiser_safe") {
    return "\n[SẮC THÁI NGÔN TỪ] Biên tập cho quảng cáo. Dùng cách nói giảm phù hợp ở chỗ chửi tục hoặc mô tả quá trực diện. Giữ đủ sự kiện, đối tượng, nghĩa y khoa và mức độ nghiêm trọng.\n";
  }
  return "\n[SẮC THÁI NGÔN TỪ] Giữ sắc thái nguyên tác. Dịch đầy đủ lời chửi, tiếng lóng, từ nhạy cảm và thuật ngữ y khoa bằng cách diễn đạt tương đương trong tiếng Việt. Giữ độ nặng, mục đích và đối tượng của từ. Viết đầy đủ nếu nguồn viết đầy đủ. Sửa lại nếu nháp tự che bằng dấu sao, bỏ từ hoặc làm nhẹ đi. Giữ cách che từ nếu chính nguyên tác đã che.\n";
}
