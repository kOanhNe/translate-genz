import type { ContentSafetyMode, StyleType, TrendIntensity } from "./types";

const SERIOUS_CONTEXT = /(?:bi thương|hy sinh|qua đời|tử vong|thiệt mạng|tai nạn|cấp cứu|bị thương|thương tích|bệnh nặng|tang lễ|người chết|thi thể|xác chết|giết người|bị giết|\b(?:mourn|death|died|killed|funeral|fatal|murder|emergency)\b|死亡|[牺犧]牲|去世|[抢搶]救|重[伤傷]|[葬丧喪][礼禮]|病危|[遗遺]体)/iu;

export function allowsTrends(style: StyleType): boolean {
  return style === "genz" || style === "genz_us" || style === "cheeky_serious";
}

export function trendToneInstruction(style: StyleType, intensity: TrendIntensity): string {
  const guide = intensity === "off" || !allowsTrends(style)
    ? "Chuyển sắc thái bằng cách diễn đạt thông thường. Không chèn meme hay câu nói theo trend."
    : intensity === "light"
      ? "Chêm nhẹ các khẩu ngữ duyên dáng, hơi châm biếm và slang Việt quen thuộc ở những câu thoại có chất hài hoặc bất lực. Đọc phải tự nhiên, dễ hiểu ngay."
      : intensity === "bold"
        ? "CHỦ ĐỘNG đẩy mạnh chất hài hước, châm biếm, dí dỏm và dùng ĐA DẠNG slang Gen Z Việt Nam (như cạn lời, tới công chuyện, hết cứu, ủa alo ai cho phép, xịt keo cứng ngắc, quê muốn độn thổ, báo thủ, mỏ hỗn, xà lơ, cấn, xu cà na, u là trời, quay xe, đỉnh nóc kịch trần, một pha xử lý đi vào lòng đất, xin phép được từ chối hiểu, dữ liệu không khớp với server gốc, thu thập dữ liệu xã hội, hướng nội hết phần đời còn lại, farm aura, delulu, slay, peak, mid, flex...) ở MỌI lượt thoại có chất hài, cà khịa, mỉa mai, trêu chọc, khoe khoang, sốc hoặc bất lực. Biến hóa từ vựng giữa các câu để không lặp từ, nhưng luôn giữ rõ nghĩa gốc và đọc phát hiểu liền."
        : "Tích cực ưu tiên lối nói châm biếm, dí dỏm và slang Gen Z Việt Nam thịnh hành ở các câu thoại có chất hài, mỉa mai, bất lực hoặc trêu chọc. Luôn giữ câu Việt mạch lạc, dễ hiểu ngay và giữ nguyên điểm nhấn hài hước đó khi soát.";
  return `\n[ĐỘ BẮT TREND] ${guide}\n`;
}

export function trendPassages(source: string): string[] {
  return source.split(/(?<=[。！？?!；;])|[\r\n]+/u)
    .map((part) => part.trim())
    .filter((part) => part && !SERIOUS_CONTEXT.test(part));
}

const DIALOGUE_CUES = [
  { pattern: /[无無][语語](?!凝[噎咽])|(?:我|真)(?:都)?服了/u, meaning: "cạn lời hoặc đến chịu", use: "bất lực hoặc ngán ngẩm. Giữ cách nói khen nếu 服了 biểu thị khâm phục.", periodSafe: true },
  { pattern: /(?:尴尬|尷尬|[丢丟][脸臉]|[丢丟]死人)[^。！？]{0,24}(?:地[缝縫]|钻|鑽|死)|(?:地[缝縫][^。！？]{0,16}[钻鑽])/u, meaning: "quê muốn độn thổ hoặc hướng nội hết phần đời còn lại", use: "xấu hổ đến mức chỉ muốn biến mất.", periodSafe: true },
  { pattern: /改口|反悔|[变變]卦/u, meaning: "quay xe", use: "đổi ý hoặc lật lời. Giữ rõ quyết định đã thay đổi." },
  { pattern: /[闯闖][祸禍]精|(?:又|[总總]是|天天)[^。！？]{0,10}(?:[闯闖][祸禍]|惹麻[烦煩])|老六/u, meaning: "báo thủ", use: "trêu người hay gây rắc rối hoặc chơi khăm. Giữ rõ việc người đó đã làm.", periodSafe: true },
  { pattern: /吃瓜群[众眾]|围观吃瓜|圍觀吃瓜|吃瓜[^。！？]{0,15}(?:八卦|[热熱][闹鬧]|爆料)|八卦/u, meaning: "hóng biến, hóng drama hoặc thu thập dữ liệu xã hội", use: "hóng chuyện của người khác." },
  { pattern: /算我一[个個]|[带帶]我一[个個]/u, meaning: "+1 máy hoặc cho tôi ké với", use: "một người xin nhập hội hoặc tham gia cùng." },
  { pattern: /嘴硬|死[鸭鴨]子嘴硬|毒舌|嘴毒/u, meaning: "mỏ hỗn hoặc cái mỏ cứng hơn đá", use: "nói móc, đanh đá hoặc cãi chày cãi cối.", periodSafe: true },
  { pattern: /胡[说說]八道|瞎扯|[满滿]嘴跑火[车車]|胡言[乱亂][语語]/u, meaning: "xà lơ hoặc dữ liệu không khớp với server gốc", use: "nói linh tinh, bịa chuyện hoặc sai sự thật." },
  { pattern: /[没沒]救了|[无無][药藥]可救|救大命/u, meaning: "hết cứu hoặc cứu tôi", use: "bất lực toàn tập trước tình huống khó đỡ.", periodSafe: true },
  { pattern: /太[离離][谱譜]|[离離][谱譜]|搞什么鬼|搞什麼鬼|[开開]什么玩笑|[开開]什麼玩笑/u, meaning: "ủa alo cái nết gì vậy, xin phép từ chối hiểu hoặc một pha xử lý đi vào lòng đất", use: "phản ứng trước hành động vô lý, khó đỡ." },
  { pattern: /倒霉|真倒霉|[点點]背|水逆/u, meaning: "xu cà na hoặc cạn phước", use: "xui xẻo liên tiếp." },
  { pattern: /[装裝]逼|[装裝]模作[样樣]|耍[帅帥]|[显顯][摆擺]|炫耀/u, meaning: "farm aura, làm màu hoặc flex", use: "cố tạo nét, khoe khoang kiếm điểm ngầu." },
  { pattern: /傻眼|石化|呆住|僵住|目瞪口呆/u, meaning: "xịt keo cứng ngắc hoặc đứng hình mất 5 giây", use: "sững sờ, á khẩu trước chuyện bất ngờ." },
  { pattern: /白日[梦夢]|自作多情|想得美|痴心妄想/u, meaning: "ảo tưởng (delulu) hoặc mơ đi cưng", use: "mơ mộng viển vông, tự luyến hài hước." },
  { pattern: /太[强強]了|太牛了|[绝絕]了|封神|太[厉厲]害/u, meaning: "đỉnh nóc kịch trần, slay hoặc quá peak", use: "khen ngợi xuất sắc, quá cuốn." },
  { pattern: /[烦煩]死了|累死了|崩[溃潰]|受不了/u, meaning: "oải cả chưởng, u là trời hoặc tới công chuyện rồi", use: "mệt mỏi, ngán ngẩm hoặc sắp bùng nổ." },
  { pattern: /不[对對][劲勁]|可疑|[总總][觉覺]得怪/u, meaning: "thấy cấn cấn hoặc hơi sus", use: "nghi ngờ có gì đó không ổn." },
  { pattern: /太[闲閒]|[闲閒]得慌|吃[饱飽][撑撐]的|[没沒]事找事/u, meaning: "rảnh rỗi sinh nông nổi hoặc đi làm công ty không em xin cho", use: "cà khịa người quá rảnh đi kiếm chuyện." },
  { pattern: /口是心非|嘴上[说說]不要|嘴上不[认認]/u, meaning: "nói một đằng làm một nẻo (cần dịch cabin) hoặc thế mà lại hay", use: "bóc mẽ sự khẩu thị tâm phi.", periodSafe: true },
  { pattern: /[谁誰][问問]你了|[没沒]人[问問]你|[关關]你什么事|[关關]你什麼事/u, meaning: "ủa alo, ai hỏi? hoặc ai hỏi mà bộ trưởng trả lời", use: "cắt lời kẻ tự khoe khoang hoặc giải thích dài dòng.", periodSafe: true },
  { pattern: /吃土|穷死了|窮死了|[没沒][钱錢]了/u, meaning: "đang trong quá trình tích lũy tài sản", use: "tự trào chuyện đang nghèo, cháy túi." },
  { pattern: /[摆擺][烂爛]|躺平|[懒懶]得[动動]/u, meaning: "động lực thoái hóa hoặc bật chế độ nằm thẳng", use: "lười biếng, buông xuôi hài hước." },
  { pattern: /背后[说說][坏壞][话話]|嚼舌根/u, meaning: "nấu xói hoặc bình luận viên ẩn danh", use: "nói xấu sau lưng.", periodSafe: true },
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
