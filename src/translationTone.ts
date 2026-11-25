import type { ContentSafetyMode, StyleType, TrendIntensity } from "./types";

const SERIOUS_CONTEXT = /(?:bi thương|hy sinh|qua đời|tử vong|thiệt mạng|tai nạn|cấp cứu|bị thương|thương tích|bệnh nặng|tang lễ|người chết|thi thể|xác chết|giết người|bị giết|\b(?:mourn|death|died|killed|funeral|fatal|murder|emergency)\b|死亡|[牺犧]牲|去世|[抢搶]救|重[伤傷]|[葬丧喪][礼禮]|病危|癌症|不治之症|[遗遺]体)/iu;

export function allowsTrends(style: StyleType): boolean {
  return style === "genz" || style === "genz_us" || style === "cheeky_serious";
}

export function isPeriodSetting(genre?: string): boolean {
  return genre === "ancient" || genre === "beast" || genre === "nien_dai";
}

export function trendToneInstruction(style: StyleType, intensity: TrendIntensity, genre?: string): string {
  if (intensity === "off" || !allowsTrends(style)) {
    return "\n[ĐỘ BẮT TREND] Giữ nguyên sắc thái bằng cách nói thông thường. Không chèn meme, slang mạng hay câu nói theo trend. Khi soát, sửa các cụm trend đã chèn ngoài yêu cầu.\n";
  }

  const frequency = intensity === "light"
    ? "Thỉnh thoảng dùng một điểm nhấn ở câu có sắc thái rõ nhất."
    : intensity === "bold"
      ? "Chủ động dùng nhiều cách nói có duyên trong một đoạn có nhiều lượt thoại phù hợp. Ưu tiên một cụm slang hoặc một câu chốt dí dỏm ở đúng điểm rơi mỗi lượt. Luân phiên sắc thái và cách nói để giữ nhịp đối đáp."
      : "Dùng slang ở những lượt thoại có tín hiệu rõ và xen kẽ câu nói đời thường để giữ nhịp.";
  const register = isPeriodSetting(genre)
    ? "Dùng khẩu ngữ dí dỏm hợp thời đại và vai vế. Tránh meme internet, tiếng Anh mạng và liên tưởng công nghệ hiện đại."
    : "Ưu tiên tiếng lóng thịnh hành trong các gợi ý khớp ý và tình huống. Có thể chọn cách nói quen thuộc trên TikTok hoặc mạng xã hội Việt nếu người đọc hiểu ngay trong câu.";

  return `
[ĐỘ BẮT TREND VÀ NHỊP THOẠI]
Dịch đúng và đủ ý rồi mới làm câu có duyên. ${frequency}
- Câu cà khịa hoặc châm biếm dùng nhịp nói lẫy, một câu đáp ngắn hoặc cách nói ngược có căn cứ trong nguồn. Nhắm đúng người hoặc hành động và giữ độ gắt.
- Đổi cách tạo tiếng cười theo cảnh. Lời than có thể tự giễu, câu bất ngờ dùng phản ứng ngắn, pha quê có thể chọc nhẹ, câu thả thính giữ sự tự nhiên và mức độ thân mật.
- ${register}
- Giữ giọng trung tính ở lời kể thông thường và lời thoại nghiêm túc. Giữ số lượng, thời lượng, quan hệ, mức xúc phạm và tình tiết. Giữ xưng hô đã lưu. Không thêm lời đùa ngoài ý gốc, nhồi nhiều meme vào một câu hoặc dùng đi dùng lại một câu cửa miệng.
- Khi soát, giữ lối nói đã dùng đúng chỗ. Nếu bản nháp còn phẳng ở câu có chất hài hoặc mỉa mai, ưu tiên sửa thành lời Việt sắc và dí dỏm theo mức đã chọn.
`;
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
  { pattern: /吃瓜群[众眾]|围观吃瓜|圍觀吃瓜|吃瓜[^。！？]{0,15}(?:八卦|[热熱][闹鬧]|爆料)|(?:聊|打[听聽]|[爱愛][听聽])八卦/u, meaning: "hóng biến hoặc hóng drama", use: "hóng chuyện của người khác." },
  { pattern: /算我一[个個]|[带帶]我一[个個]/u, meaning: "+1 máy hoặc cho tôi ké với", use: "một người xin nhập hội hoặc tham gia cùng." },
  { pattern: /嘴硬/u, meaning: "cứng miệng hoặc cãi cố", use: "cố chối hoặc không chịu nhận dù đã rõ.", periodSafe: true },
  { pattern: /[阴陰][阳陽]怪[气氣]|毒舌|嘴毒/u, meaning: "cà khịa, nói mát hoặc miệng lưỡi sắc lẹm", use: "nói móc hoặc nhận xét rất sắc. Giữ mức độ của lời gốc." },
  { pattern: /胡[说說]八道|瞎扯|[满滿]嘴跑火[车車]|胡言[乱亂][语語]/u, meaning: "xà lơ hoặc dữ liệu không khớp với server gốc", use: "nói linh tinh, bịa chuyện hoặc sai sự thật." },
  { pattern: /[没沒]救了|救大命/u, meaning: "hết cứu hoặc cứu tôi", use: "than đùa trước tình huống khó đỡ. Giữ lời kêu cứu hoặc mô tả y khoa khi nguồn dùng theo nghĩa đen." },
  { pattern: /[离離][谱譜]|搞什[么麼]鬼|[开開]什[么麼]玩笑/u, meaning: "khó đỡ, làm cái trò gì vậy hoặc đùa nhau à", use: "phản ứng trước việc vô lý. Giữ chức năng hỏi hoặc cảm thán của câu gốc." },
  { pattern: /倒霉|真倒霉|[点點]背|水逆/u, meaning: "xu cà na hoặc cạn phước", use: "xui xẻo liên tiếp." },
  { pattern: /[装裝]逼|[装裝]模作[样樣]|耍[帅帥]|[显顯][摆擺]|炫耀/u, meaning: "farm aura, làm màu hoặc flex", use: "cố tạo nét, khoe khoang kiếm điểm ngầu." },
  { pattern: /傻眼|石化|呆住|僵住|目瞪口呆/u, meaning: "đứng hình, sững người hoặc xịt keo", use: "phản ứng sững sờ. Chỉ dùng slang khi giọng phù hợp. Giữ nguyên thời lượng nếu nguồn có nêu." },
  { pattern: /白日[梦夢]|自作多情|想得美|痴心妄想/u, meaning: "ảo tưởng (delulu) hoặc mơ đi cưng", use: "mơ mộng viển vông, tự luyến hài hước." },
  { pattern: /太[强強]了|太牛了|[绝絕]了|封神|太[厉厲]害/u, meaning: "đỉnh nóc kịch trần, slay hoặc quá peak", use: "khen ngợi xuất sắc, quá cuốn." },
  { pattern: /[烦煩]死了|累死了|崩[溃潰]|受不了/u, meaning: "oải cả chưởng, u là trời hoặc tới công chuyện rồi", use: "mệt mỏi, ngán ngẩm hoặc sắp bùng nổ." },
  { pattern: /不[对對][劲勁]|可疑|[总總][觉覺]得怪/u, meaning: "thấy cấn cấn hoặc hơi sus", use: "nghi ngờ có gì đó không ổn." },
  { pattern: /太[闲閒]|[闲閒]得慌|吃[饱飽][撑撐]的|[没沒]事找事/u, meaning: "rảnh rỗi sinh nông nổi hoặc đi làm công ty không em xin cho", use: "cà khịa người quá rảnh đi kiếm chuyện." },
  { pattern: /口是心非|嘴上[说說]不要|嘴上不[认認]/u, meaning: "miệng nói một đằng, lòng nghĩ một nẻo", use: "lời nói trái với suy nghĩ hoặc mong muốn của nhân vật.", periodSafe: true },
  { pattern: /[谁誰][问問]你了|[没沒]人[问問]你/u, meaning: "ai hỏi đâu hoặc ai hỏi mà trả lời", use: "trêu chọc hoặc cắt lời người chen vào khi chưa được hỏi." },
  { pattern: /吃土|穷死了|窮死了|[没沒][钱錢]了/u, meaning: "cháy túi hoặc ví rỗng", use: "than hết tiền. Giữ đúng tình trạng tài chính nếu cảnh nghiêm túc." },
  { pattern: /[摆擺][烂爛]|躺平|[懒懶]得[动動]/u, meaning: "động lực thoái hóa hoặc bật chế độ nằm thẳng", use: "lười biếng, buông xuôi hài hước." },
  { pattern: /背后[说說][坏壞][话話]|嚼舌根/u, meaning: "nấu xói hoặc nói xấu sau lưng", use: "chê bai người khác khi họ vắng mặt." },
  { pattern: /土味情[话話]|撩[我你他她人]/u, meaning: "thả thính hoặc cưa cẩm", use: "có chủ ý tán tỉnh trong lời thoại. Giữ mức độ nghiêm túc của lời tỏ tình." },
  { pattern: /打趣|[调調]侃|[开開]涮/u, meaning: "trêu cho vui hoặc chọc quê", use: "một người trêu chọc có chủ ý. Giữ nội dung chọc và mức độ thân mật.", periodSafe: true },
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
