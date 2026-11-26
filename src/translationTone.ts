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
    return "\n[ĐỘ BẮT TREND] Giữ nguyên sắc thái bằng cách nói thông thường. Không chèn meme, slang mạng hay câu nói theo trend.\n";
  }

  const isGenZ = style === "genz" || style === "cheeky_serious";
  const period = isPeriodSetting(genre);

  const frequency = intensity === "light"
    ? "Chủ động cài cắm điểm nhấn dí dỏm hoặc slang Việt ở những câu thoại có sắc thái hài hước, cà khịa hay cảm thán rõ nhất."
    : intensity === "bold"
      ? "MẠNH DẠN và CHỦ ĐỘNG bung tối đa chất Gen Z Việt Nam: thêm nhiều slang Gen Z thịnh hành, lối nói châm biếm sắc bén, cà khịa có duyên, xéo xắt và câu chốt dí dỏm ở mọi lượt thoại, phản ứng và độc thoại nội tâm phù hợp. Ưu tiên biến câu thoại phẳng thành câu nói mặn mòi, có điểm rơi ăn tiền; luân phiên đa dạng từ lóng và sắc thái để lời thoại sống động, không lặp một câu cửa miệng."
      : "Chủ động dùng nhiều slang Gen Z Việt Nam, cách nói châm biếm và dí dỏm ở các lượt thoại, phản ứng hay suy nghĩ nội tâm phù hợp, xen kẽ tự nhiên với khẩu ngữ đời thường để giữ nhịp mượt mà.";

  const register = period
    ? "Dùng khẩu ngữ dí dỏm, mỉa mai sắc sảo hợp thời đại và vai vế. Tránh meme internet, tiếng Anh mạng và liên tưởng công nghệ hiện đại."
    : "Ưu tiên tiếng lóng thịnh hành, từ lóng Gen Z Việt Nam (TikTok, Threads, mạng xã hội Việt) và lối nói châm biếm mặn mòi khi khớp ý và tình huống để người đọc bật cười và hiểu ngay trong câu.";

  const genZToolkit = isGenZ && !period
    ? `
- KHO PHẢN XẠ SLANG GEN Z VIỆT NAM & LỐI CHÂM BIẾM (tự do chọn cụm khớp tình huống và biến tấu mượt theo vai vế, KHÔNG nhồi nhét gượng gạo):
  + Châm biếm / cà khịa / xéo xắt: "ảo tưởng sức mạnh", "delulu", "làm màu", "tạo nét", "farm aura", "đỉnh thật sự đấy", "bái phục nước đi này", "tiêu chuẩn kép", "tự tin thái quá", "nghe hợp lý nhưng không thuyết phục lắm", "ai hỏi đâu mà trả lời", "rảnh rỗi sinh nông nổi".
  + Cắt lời / dập lửa / coi thường: "bớt giỡn", "tém tém lại giùm", "mơ đi cưng", "nghỉ khỏe đi", "thôi xin luôn", "đâu tới lượt bạn lên tiếng", "hết cứu", "cạn lời".
  + Bất ngờ / sốc / cạn lời / khó đỡ: "ủa alo?", "xịt keo cứng ngắc", "đứng hình mất nhịp", "ảo ma thật sự", "khó đỡ", "hết nước chấm", "cứu tôi với", "xu cà na", "tới công chuyện rồi", "toang thật rồi".
  + Drama / hai mặt / hóng chuyện / quê độ: "hóng biến", "hóng drama", "nấu xói", "trà xanh chính hiệu", "diễn sâu quá rồi đấy", "lật mặt nhanh hơn lật bánh tráng", "quê muốn độn thổ", "hướng nội hết phần đời", "cấn cấn", "hơi sus".
  + Khen / trầm trồ / u mê / than thở: "đỉnh nóc kịch trần", "quá slay", "quá peak", "out trình", "mười điểm không có nhưng", "lụy tình hết cứu", "oải cả chưởng", "cháy túi", "bật chế độ nằm thẳng".
- PHONG CÁCH CHÂM BIẾM & DÍ DỎM: Thay vì dịch thẳng tuột khô khan, hãy ưu tiên lối nói ngược đầy ẩn ý, mỉa mai nhẹ mà thấm, tự giễu thông minh hoặc chốt hạ bằng một cụm slang Việt cực gắt nhưng chuẩn xác về nghĩa.`
    : "";

  return `
[ĐỘ BẮT TREND, SLANG GEN Z & NHỊP THOẠI]
Dịch đúng và đủ ý rồi nâng tầm câu thoại thật mặn mòi, có duyên và giàu chất Gen Z Việt Nam. ${frequency}
- Câu cà khịa hoặc châm biếm dùng nhịp nói lẫy, nói ngược sâu cay, một câu đáp ngắn sắc lẹm hoặc câu chốt mỉa mai có căn cứ trong nguồn. Nhắm đúng người hoặc hành động và giữ đúng độ gắt.
- Đổi cách tạo tiếng cười linh hoạt theo cảnh: lời than thì tự giễu mặn mà, câu bất ngờ dùng phản ứng cực gọn, pha quê thì chọc cho thấm, màn khoe khoang thì bóc mẽ xéo xắt, câu thả thính giữ sự duyên dáng và mức độ thân mật.
- ${register}${genZToolkit}
- Giữ giọng nghiêm túc và tôn trọng ở cảnh bi thương, tang tóc, cấp cứu hoặc lời thoại trang trọng thật sự. Giữ số lượng, thời lượng, quan hệ, mức xúc phạm và tình tiết. Giữ xưng hô đã lưu. Không bịa thêm tình tiết ngoài ý gốc, không nhồi nhiều meme đè lên nhau trong một câu và không lặp đi lặp lại cùng một từ lóng liên tiếp.
`;
}

export function trendPassages(source: string): string[] {
  return source.split(/(?<=[。！？?!；;])|[\r\n]+/u)
    .map((part) => part.trim())
    .filter((part) => part && !SERIOUS_CONTEXT.test(part));
}

const DIALOGUE_CUES = [
  { pattern: /[无無][语語](?!凝[噎咽])|(?:我|真)(?:都)?服了/u, meaning: "cạn lời, hết nói nổi hoặc đến chịu", use: "bất lực hoặc ngán ngẩm. Giữ cách nói khen nếu 服了 biểu thị khâm phục.", periodSafe: true },
  { pattern: /(?:尴尬|尷尬|[丢丟][脸臉]|[丢丟]死人)[^。！？]{0,24}(?:地[缝縫]|钻|鑽|死)|(?:地[缝縫][^。！？]{0,16}[钻鑽])/u, meaning: "quê muốn độn thổ hoặc hướng nội hết phần đời", use: "xấu hổ đến mức chỉ muốn biến mất.", periodSafe: true },
  { pattern: /改口|反悔|[变變]卦/u, meaning: "quay xe hoặc bẻ lái gắt", use: "đổi ý hoặc lật lời. Giữ rõ quyết định đã thay đổi." },
  { pattern: /[闯闖][祸禍]精|(?:又|[总總]是|天天)[^。！？]{0,10}(?:[闯闖][祸禍]|惹麻[烦煩])/u, meaning: "báo thủ hoặc chuyên gia gây họa", use: "trêu người hay gây rắc rối. Giữ rõ việc người đó đã làm." },
  { pattern: /吃瓜群[众眾]|围观吃瓜|圍觀吃瓜|吃瓜[^。！？]{0,15}(?:八卦|[热熱][闹鬧]|爆料)|(?:聊|打[听聽]|[爱愛][听聽])八卦/u, meaning: "hóng biến hoặc hóng drama", use: "hóng chuyện của người khác." },
  { pattern: /算我一[个個]|[带帶]我一[个個]/u, meaning: "+1 máy hoặc cho tôi ké kèo với", use: "một người xin nhập hội hoặc tham gia cùng." },
  { pattern: /嘴硬/u, meaning: "cứng miệng, cãi cố hoặc cố chấp không chịu nhận", use: "cố chối hoặc không chịu nhận dù đã rõ.", periodSafe: true },
  { pattern: /[阴陰][阳陽]怪[气氣]|毒舌|嘴毒/u, meaning: "cà khịa, xéo xắt, nói mát hoặc miệng lưỡi sắc lẹm", use: "nói móc hoặc nhận xét rất sắc. Giữ mức độ của lời gốc." },
  { pattern: /胡[说說]八道|瞎扯|[满滿]嘴跑火[车車]|胡言[乱亂][语語]/u, meaning: "nói xà lơ, bốc phét hoặc dữ liệu không khớp với server gốc", use: "nói linh tinh, bịa chuyện hoặc sai sự thật." },
  { pattern: /[没沒]救了|救大命/u, meaning: "hết cứu hoặc cứu tôi với", use: "than đùa trước tình huống khó đỡ. Giữ lời kêu cứu hoặc mô tả y khoa khi nguồn dùng theo nghĩa đen." },
  { pattern: /[离離][谱譜]|搞什[么麼]鬼|[开開]什[么麼]玩笑/u, meaning: "ảo ma thật sự, khó đỡ, làm cái trò gì vậy hoặc đùa nhau à", use: "phản ứng trước việc vô lý. Giữ chức năng hỏi hoặc cảm thán của câu gốc." },
  { pattern: /倒霉|真倒霉|[点點]背|水逆/u, meaning: "xu cà na, cạn phước hoặc tới số rồi", use: "xui xẻo liên tiếp." },
  { pattern: /[装裝]逼|[装裝]模作[样樣]|耍[帅帥]|[显顯][摆擺]|炫耀/u, meaning: "farm aura, làm màu, tạo nét hoặc flex", use: "cố tạo nét, khoe khoang kiếm điểm ngầu." },
  { pattern: /傻眼|石化|呆住|僵住|目瞪口呆/u, meaning: "đứng hình, sững người hoặc xịt keo cứng ngắc", use: "phản ứng sững sờ. Chỉ dùng slang khi giọng phù hợp. Giữ nguyên thời lượng nếu nguồn có nêu." },
  { pattern: /白日[梦夢]|自作多情|想得美|痴心妄想/u, meaning: "ảo tưởng sức mạnh (delulu) hoặc mơ đi cưng", use: "mơ mộng viển vông, tự luyến hài hước." },
  { pattern: /太[强強]了|太牛了|[绝絕]了|封神|太[厉厲]害/u, meaning: "đỉnh nóc kịch trần, quá slay, out trình hoặc quá peak", use: "khen ngợi xuất sắc, quá cuốn." },
  { pattern: /[烦煩]死了|累死了|崩[溃潰]|受不了/u, meaning: "oải cả chưởng, u là trời hoặc tới công chuyện rồi", use: "mệt mỏi, ngán ngẩm hoặc sắp bùng nổ." },
  { pattern: /不[对對][劲勁]|可疑|[总總][觉覺]得怪/u, meaning: "thấy cấn cấn hoặc hơi sus", use: "nghi ngờ có gì đó không ổn." },
  { pattern: /太[闲閒]|[闲閒]得慌|吃[饱飽][撑撐]的|[没沒]事找事/u, meaning: "rảnh rỗi sinh nông nổi hoặc đi làm công ty không em xin cho", use: "cà khịa người quá rảnh đi kiếm chuyện." },
  { pattern: /口是心非|嘴上[说說]不要|嘴上不[认認]/u, meaning: "miệng nói một đằng, lòng nghĩ một nẻo (cần dịch cabin)", use: "lời nói trái với suy nghĩ hoặc mong muốn của nhân vật.", periodSafe: true },
  { pattern: /[谁誰][问問]你了|[没沒]人[问問]你/u, meaning: "ai hỏi đâu hoặc ai hỏi mà trả lời", use: "trêu chọc hoặc cắt lời người chen vào khi chưa được hỏi." },
  { pattern: /吃土|穷死了|窮死了|[没沒][钱錢]了/u, meaning: "cháy túi, ví rỗng hoặc chuẩn bị cạp đất", use: "than hết tiền. Giữ đúng tình trạng tài chính nếu cảnh nghiêm túc." },
  { pattern: /[摆擺][烂爛]|躺平|[懒懶]得[动動]/u, meaning: "động lực thoái hóa hoặc bật chế độ nằm thẳng", use: "lười biếng, buông xuôi hài hước." },
  { pattern: /背后[说說][坏壞][话話]|嚼舌根/u, meaning: "nấu xói hoặc nói xấu sau lưng", use: "chê bai người khác khi họ vắng mặt." },
  { pattern: /土味情[话話]|撩[我你他她人]/u, meaning: "thả thính, cưa cẩm hoặc quăng thính sến rện", use: "có chủ ý tán tỉnh trong lời thoại. Giữ mức độ nghiêm túc của lời tỏ tình." },
  { pattern: /打趣|[调調]侃|[开開]涮/u, meaning: "trêu cho vui, chọc quê hoặc cà khịa nhẹ", use: "một người trêu chọc có chủ ý. Giữ nội dung chọc và mức độ thân mật.", periodSafe: true },
  { pattern: /[别別][闹鬧]了|少[废廢][话話]|[别別][废廢][话話]|省省吧|得了吧/u, meaning: "bớt giỡn, tém tém lại giùm, thôi xin luôn hoặc nghỉ khỏe đi", use: "gạt phắt, cắt lời hoặc châm biếm người nói nhảm hay làm phiền." },
  { pattern: /厚[颜顏][无無][耻恥]|不要[脸臉]|[脸臉]皮真厚|哪[来來]的自信/u, meaning: "mặt dày hơn tường thành hoặc lấy đâu ra cái tự tin cỡ đó vậy", use: "cà khịa, mỉa mai sự trơ trẽn hay tự luyến quá đà." },
  { pattern: /可真行|真有你的|了不起啊|真[厉厲]害啊/u, meaning: "đỉnh thật sự đấy, hay lắm luôn á hoặc tại hạ xin bái phục nước đi này", use: "khen ngược, châm biếm mỉa mai khi đối phương làm chuyện dở hơi hoặc quá đáng." },
  { pattern: /[绿綠]茶|白[莲蓮]花|[装裝][无無]辜|[装裝]可[怜憐]|[两兩]面三刀/u, meaning: "trà xanh chính hiệu, diễn sâu quá rồi đấy hoặc bạch liên hoa", use: "bóc mẽ kiểu giả vờ ngây thơ, giả tạo hoặc hai mặt." },
  { pattern: /[双雙][标標]|翻[脸臉]比翻[书書][还還]快|[过過]河拆[桥橋]/u, meaning: "tiêu chuẩn kép hoặc lật mặt nhanh hơn lật bánh tráng", use: "châm biếm sự tráo trở, thay lòng đổi dạ hoặc áp đặt hai tiêu chuẩn." },
  { pattern: /不是吧|真的假的|[疯瘋]了吧|笑死我了|笑死/u, meaning: "ủa alo?, thật không vậy trời?, bị làm sao vậy? hoặc cười xỉu", use: "phản ứng ngỡ ngàng, bật cười hoặc không tin nổi vào mắt mình." },
  { pattern: /完蛋了|完了完了|死定了|[惨慘]了|出大事了/u, meaning: "toang rồi, xác định luôn hoặc tới công chuyện rồi", use: "hoảng hốt, than trời vì sắp gặp rắc rối lớn trong tình huống hài hước hoặc kịch tính." },
  { pattern: /[舔][狗]|[恋戀][爱愛][脑腦]|上[头頭]/u, meaning: "lụy tình hết cứu, não yêu đương hoặc dính cứng ngắc", use: "trêu chọc người mê muội, u mê vì tình." },
  { pattern: /[气氣]死我了|有病吧|神[经經]病|[凭憑]什[么麼]/u, meaning: "tức cái lồng ngực, bị cấn hay gì? hoặc lấy quyền gì mà nói vậy?", use: "phản ứng gắt, bức xúc hoặc chất vấn sắc lẹm." },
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
