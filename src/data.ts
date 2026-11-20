export const PRESET_LANGUAGES = [
  { code: "auto", name: "Tự động phát hiện", flag: "🌐" },
  { code: "vi", name: "Tiếng Việt", flag: "🇻🇳" },
  { code: "en", name: "Tiếng Anh (English)", flag: "🇺🇸" },
  { code: "ja", name: "Tiếng Nhật (日本語)", flag: "🇯🇵" },
  { code: "ko", name: "Tiếng Hàn (한국어)", flag: "🇰🇷" },
  { code: "zh", name: "Tiếng Trung (中文)", flag: "🇨🇳" },
  { code: "fr", name: "Tiếng Pháp (Français)", flag: "🇫🇷" }
];

export const STYLE_DEFINITIONS = [
  {
    id: "professional",
    name: "Chuyên Nghiệp",
    desc: "Dịch thuật chuẩn chỉnh, học thuật, đạt độ chính xác cao nhất về từ vựng.",
    color: "from-blue-500 to-indigo-600",
    badge: "Kinh tế - Học thuật"
  },
  {
    id: "office",
    name: "Công Sở",
    desc: "Văn phong nhã nhặn bản xứ, phù hợp cho viết email, báo cáo doanh nghiệp.",
    color: "from-emerald-500 to-teal-600",
    badge: "Corporate & Email"
  },
  {
    id: "daily",
    name: "Giao Tiếp",
    desc: "Tự nhiên đời thường, sinh động chuẩn bản xứ để đối thoại hằng ngày.",
    color: "from-amber-500 to-orange-600",
    badge: "Đời thường - Bản địa"
  },
  {
    id: "genz",
    name: "Cợt Nhả & Bắt Trend Gen Z 🇻🇳",
    desc: "Giữ 100% nghĩa gốc nhưng lời thoại nảy, đanh đá, dí dỏm, mỉa sắc sảo và bắt trend Gen Z / TikTok / Threads đúng nơi đúng lúc.",
    color: "from-purple-500 via-pink-500 to-rose-600",
    badge: "Cợt nhả có duyên · Bắt trend"
  },
  {
    id: "genz_us",
    name: "Hot Trend Mỹ 🇺🇸",
    desc: "Bản địa hóa lóng Mỹ của Gen Z Tây (rizz, no cap, slay, cooked, glow up...) đối sánh cực mượt.",
    color: "from-sky-500 to-blue-600",
    badge: "English/US Slang"
  }
];

export const TTS_EMOTION_TAGS = [
  { tag: "[laughter]", label: "Cười", desc: "Bật cười, cười lớn, khà khà, vui vẻ", icon: "😂", border: "border-amber-700/60 bg-amber-950/30 text-amber-300 hover:bg-amber-900/50" },
  { tag: "[sigh]", label: "Thở dài", desc: "Thở dài, thở hắt ra, ngán ngẩm, bất lực", icon: "😮‍💨", border: "border-blue-700/60 bg-blue-950/30 text-blue-300 hover:bg-blue-900/50" },
  { tag: "[surprise-ah]", label: "Ngạc nhiên", desc: "A!, Á!, ngỡ ngàng, giật mình sửng sốt", icon: "😲", border: "border-purple-700/60 bg-purple-950/30 text-purple-300 hover:bg-purple-900/50" },
  { tag: "[question-ah]", label: "Thắc mắc", desc: "Hả?, Hở?, Sao cơ?, nghi vấn", icon: "❓", border: "border-cyan-700/60 bg-cyan-950/30 text-cyan-300 hover:bg-cyan-900/50" },
  { tag: "[dissatisfaction-hnn]", label: "Bất mãn", desc: "Hừ!, Hứ!, khó chịu, khinh bỉ, hậm hực", icon: "😤", border: "border-rose-700/60 bg-rose-950/30 text-rose-300 hover:bg-rose-900/50" },
  { tag: "[snicker]", label: "Cười khẩy", desc: "Cười nhạo, cười đểu, mỉa mai", icon: "😏", border: "border-orange-700/60 bg-orange-950/30 text-orange-300 hover:bg-orange-900/50" },
  { tag: "[gasp]", label: "Giật mình", desc: "Hít sâu khí lạnh, hoảng hốt bàng hoàng", icon: "😱", border: "border-yellow-700/60 bg-yellow-950/30 text-yellow-300 hover:bg-yellow-900/50" },
  { tag: "[whisper]", label: "Thì thầm", desc: "Nói nhỏ, thì thào dặn dò bí mật", icon: "🤫", border: "border-emerald-700/60 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-900/50" },
  { tag: "[crying]", label: "Khóc", desc: "Nức nở, thút thít, nghẹn ngào lệ rơi", icon: "😭", border: "border-sky-700/60 bg-sky-950/30 text-sky-300 hover:bg-sky-900/50" },
  { tag: "[chuckle]", label: "Cười mỉm", desc: "Cười thầm, cười tủm tỉm nhẹ nhàng", icon: "🤭", border: "border-teal-700/60 bg-teal-950/30 text-teal-300 hover:bg-teal-900/50" },
  { tag: "[angry]", label: "Giận dữ", desc: "Quát tháo, gầm lên thịnh nộ, sôi máu", icon: "😡", border: "border-red-700/60 bg-red-950/30 text-red-300 hover:bg-red-900/50" },
  { tag: "[nervous]", label: "Lúng túng", desc: "Ngập ngừng, bối rối, run rẩy", icon: "😰", border: "border-indigo-700/60 bg-indigo-950/30 text-indigo-300 hover:bg-indigo-900/50" }
];

export const STORY_NARRATION_PRESETS = [
  { label: "Mở đầu: Chuyện kể rằng...", text: "Chuyện kể rằng, ", icon: "🎬", type: "intro" as const },
  { label: "Mở đầu: Mọi chuyện bắt đầu...", text: "Mọi chuyện bắt đầu khi ", icon: "⏳", type: "intro" as const },
  { label: "Mở đầu: Câu chuyện xoay quanh...", text: "Câu chuyện ngày hôm nay xoay quanh ", icon: "📖", type: "intro" as const },
  { label: "Kết bài: Bạn nghĩ sao?", text: " Liệu nhân vật chính có vượt qua được thử thách này? Bạn nghĩ sao về điều này? Hãy để lại bình luận chia sẻ bên dưới nhé!", icon: "💬", type: "outro" as const },
  { label: "Kết bài: Đón chờ tập sau", text: " Cục diện sẽ biến chuyển ra sao trong tập tiếp theo? Hãy để lại cảm nghĩ và bấm theo dõi để đón xem nhé!", icon: "🔔", type: "outro" as const }
];

export const PRESET_PROMPTS_FOR_TRANSLATION = [
  {
    source: "auto",
    target: "vi",
    style: "genz" as const,
    label: "Kế hoạch chưa làm (Dự án ma)",
    text: "Tôi đã định đi du lịch từ năm ngoái nhưng đến bây giờ vẫn chưa đi được."
  },
  {
    source: "auto",
    target: "vi",
    style: "genz" as const,
    label: "Tiêu chuẩn kép (Công chúa phòng trọ)",
    text: "Cô ấy sống đơn giản nhưng lại đòi hỏi người yêu phải có tài chính tốt."
  },
  {
    source: "auto",
    target: "vi",
    style: "genz" as const,
    label: "Ẩn ý thật sự (Dịch cabin)",
    text: "Anh ấy nói không cần tiền, nhưng thực ra rất muốn."
  },
  {
    source: "auto",
    target: "vi",
    style: "genz" as const,
    label: "Mưa uể oải (Oải cả chưởng)",
    text: "Trời mưa liên miên, tôi cảm thấy mệt mỏi và chẳng muốn làm gì."
  },
  {
    source: "auto",
    target: "vi",
    style: "genz" as const,
    label: "Quá rảnh rỗi (Đi làm công ty)",
    text: "Bạn nghĩ ra chuyện kỳ quặc quá, chắc là rảnh rỗi lắm phải không?"
  },
  {
    source: "auto",
    target: "vi",
    style: "genz" as const,
    label: "Khó tin (Về kể không ai tin)",
    text: "Chuyện này khó tin đến mức kể ra cũng không ai tin."
  },
  {
    source: "auto",
    target: "vi",
    style: "genz" as const,
    label: "Khí chất (Bá khí / Aura)",
    text: "Anh ấy trông bình thường nhưng có sức hút đặc biệt."
  },
  {
    source: "auto",
    target: "vi",
    style: "genz" as const,
    label: "Cùng tham gia (+1 máy)",
    text: "Mọi người đều chuẩn bị xong rồi, còn bạn thì sao?"
  },
  {
    source: "en",
    target: "vi",
    style: "genz_us" as const,
    label: "Slang Mỹ 🇺🇸 (Cooked, Rizz, Slay)",
    text: "That lowkey cooked me. He has unlimited rizz but overall his presentation totally slayed, no cap!"
  },
  {
    source: "zh",
    target: "vi",
    style: "genz" as const,
    label: "Truyện Trung 🇨🇳 (Ăn dưa, Sảng văn)",
    text: "那个大佬平时很低调很社恐，但是今天打脸了那些吃瓜群众，现场看他写的爽文简直太让人崇拜了。"
  },
  {
    source: "zh",
    target: "vi",
    style: "genz" as const,
    label: "Lồng tiếng Video 🎬 (Ủa alo ai cho phép?)",
    text: "你怎么敢不打招呼就随便动我的东西？谁给你的胆子？"
  },
  {
    source: "auto",
    target: "vi",
    style: "genz" as const,
    label: "Threads Cà Khịa 🧵 (Dữ liệu không khớp server)",
    text: "Hắn vừa ba hoa rằng mình quen biết toàn nhân vật quyền lực, nhưng tôi biết thừa hắn đang nói dối."
  },
  {
    source: "en",
    target: "vi",
    style: "genz_us" as const,
    label: "Bình luận bùng nổ 💬 (Let him cook / Peak)",
    text: "Don't stop him now, he is about to turn the whole game around with that masterclass performance!"
  }
];

export const LESSON_2026_GUIDE = {
  title: "📖 Dịch Đúng Nghĩa + Cợt Nhả Bắt Trend",
  subtitle: "Giữ chắc nghĩa gốc, viết như người thật nói, cà khịa có duyên và chỉ dùng trend khi đúng ngữ cảnh",
  rules: [
    {
      num: 1,
      title: "Nghĩa gốc là nền — KHÔNG đổi tí nào",
      desc: "Trước khi bắt trend, phải nắm chắc 3 thứ: Ai nói? Nói với ai? Ý cốt là gì? Tránh dịch lố sai hoàn cảnh."
    },
    {
      num: 2,
      title: "Chọn trend đúng vị — không lấy meme thay nghĩa",
      desc: "Chỉ dùng cụm trend khi nghĩa và sắc thái thật sự khớp. Một câu tối đa một điểm nhấn; không ghép slang cho vui tai hoặc tự thêm punchline làm đổi ý."
    },
    {
      num: 3,
      title: "Dịch đúng trước, làm duyên sau",
      desc: "Hiểu câu gốc → xác định người nói và sắc thái → viết lại bằng tiếng Việt tự nhiên → thêm một nét hài nếu hợp → đọc to để loại câu gượng."
    },
    {
      num: 4,
      title: "Giữ đúng giọng nhân vật",
      desc: "Bạn bè có thể nói lầy lội; người lớn, cấp trên hoặc nhân vật trang trọng cần tiết chế. Không ép mọi nhân vật nói cùng một giọng Gen Z."
    },
    {
      num: 5,
      title: "Biết lúc nào nên nghiêm túc",
      desc: "Cảnh bi thương, tình cảm chân thành, y tế, tai nạn hoặc pháp lý cần được dịch tử tế. Đừng biến mọi câu thành meme và đừng khẳng định một cụm đang thịnh hành nếu chưa có căn cứ."
    }
  ],
  trendTable: [
    { original: "Kế hoạch lâu không thực hiện", trend: "Dự án ma", badge: "Thịnh hành MXH", example: "Đi chơi à? Dự án ma từ năm ngoái rồi đó" },
    { original: "Khí chất, phong độ tự nhiên", trend: "Bá khí / Aura", badge: "Thịnh hành MXH", example: "Bình thường mà bá khí toát ra ngút ngàn" },
    { original: "Cố tình tạo khoảnh khắc kiếm điểm ngầu (làm màu)", trend: "Farm aura", badge: "Meme MXH", example: "Đứng tạo dáng bật ô dưới mưa để farm aura hả?" },
    { original: "Làm rất tốt, thể hiện xuất sắc", trend: "Cook / Let him cook", badge: "Slang Comment", example: "Cứ bình tĩnh để anh ấy cook, màn này đỉnh chóp luôn" },
    { original: "Đỉnh cao, cực kỳ xuất sắc", trend: "Peak / Slay / GOAT", badge: "Slang Comment", example: "Màn biểu diễn hôm nay đúng chuẩn peak, slay hết nước chấm" },
    { original: "Bình thường, không có gì nổi bật", trend: "Mid / Flop", badge: "Slang Comment", example: "Đoạn phim này xem cứ thấy mid, không có gì ấn tượng" },
    { original: "Người chuyên gây rắc rối", trend: "Báo / Báo thủ", badge: "Khẩu ngữ phổ biến", example: "Nhờ ông báo thủ này giúp việc đúng là nước đi mạo hiểm" },
    { original: "Nói dối bị bóc mẽ, chém gió mâu thuẫn", trend: "Dữ liệu không khớp với server gốc", badge: "Slang Threads", example: "Lời huynh vừa kể xem ra dữ liệu không khớp với server gốc rồi nha" },
    { original: "Đi hóng hớt, quan sát người khác", trend: "Thu thập dữ liệu xã hội", badge: "Slang Threads", example: "Ta đâu có nhiều chuyện, chỉ đang tích cực thu thập dữ liệu xã hội xíu thôi" },
    { original: "Cháy túi, hết tiền nhưng nói văn vẻ", trend: "Đang tích lũy tài sản", badge: "Slang Threads", example: "Dạo này đang bận tích lũy tài sản nên xin phép ăn mì gói" },
    { original: "Nói nhanh hơn nghĩ, phát ngôn bốc đồng", trend: "Miệng vặn ga đi trước, não lả lướt theo sau", badge: "Slang Threads", example: "Nói năng kiểu miệng vặn ga đi trước, não lả lướt theo sau thế này thì ai cứu nổi" },
    { original: "Quá quê độ, muốn trốn cả đời", trend: "Hướng nội hết phần đời còn lại", badge: "Khẩu ngữ phổ biến", example: "Gọi nhầm tên trước cả hội trường, muốn hướng nội hết phần đời còn lại" },
    { original: "Biến cố thử thách bắt buộc phải tự trải qua", trend: "Canon event", badge: "Slang MXH", example: "Thôi đừng can thiệp, đó là canon event của nó rồi, phải ngã mới sáng mắt" },
    { original: "Tụt hứng mất cảm tình đột ngột", trend: "Dính ick / Ick", badge: "Slang Hẹn hò", example: "Đang nói chuyện vui vẻ tự nhiên làm hành động đó là dính ick ngang" },
    { original: "Mối quan hệ mập mờ, không nhãn dán", trend: "Situationship / Talking stage", badge: "Slang Tình cảm", example: "Ở trong cái situationship này mãi mệt mỏi ghê á" },
    { original: "Phản bác đanh đá khi bị tự tiện", trend: "Ủa alo ai cho phép?", badge: "Lồng tiếng Video", example: "Ủa alo ai cho phép tự tiện lục đồ của người khác vậy?" },
    { original: "Ngao ngán tính nết khó ở", trend: "Cái nết này là sao? / Rồi ai chịu nổi?", badge: "Lồng tiếng Video", example: "Ủa rồi cái nết giận dỗi ngang ngược này là sao? Rồi ai chịu nổi?" },
    { original: "Bất lực trước lý lẽ cùn", trend: "Xin phép được từ chối hiểu", badge: "Lồng tiếng Video", example: "Giải thích vô lý kiểu đó thì ta xin phép được từ chối hiểu luôn" },
    { original: "Xử lý sai lầm gây hậu quả thảm họa", trend: "Một pha xử lý đi vào lòng đất", badge: "Lồng tiếng Video", example: "Cứu nguy đâu không thấy, chỉ thấy một pha xử lý đi vào lòng đất" },
    { original: "Đến lúc gặp rắc rối lớn", trend: "Tới công chuyện rồi / Này là hết cứu", badge: "Lồng tiếng Video", example: "Phen này thì tới công chuyện rồi, này là hết cứu thật sự" },
    { original: "Khen cực phẩm đỉnh cao", trend: "Đỉnh nóc kịch trần / Cũng ra gì và này nọ", badge: "Lồng tiếng Video", example: "Màn lật kèo đỉnh nóc kịch trần, cũng ra gì và này nọ đấy chứ" },
    { original: "Điều kiện bình thường nhưng đòi hỏi cao", trend: "Công chúa phòng trọ / Hoàng tử ký túc xá", badge: "Thịnh hành MXH", example: "Ở phòng trọ mà chuẩn công chúa phòng trọ hả?" },
    { original: "Giải thích ý thật ẩn sau lời nói", trend: "Dịch cabin", badge: "Khẩu ngữ phổ biến", example: "Để mình dịch cabin: miệng nói không cần, lòng rất muốn" },
    { original: "Khen thứ xưa nhưng vẫn tốt", trend: "Cổ điển, tôn trọng", badge: "Meme tôn trọng", example: "Gu này đúng chuẩn: Cổ điển, tôn trọng" },
    { original: "Quá rảnh nên nghĩ ra chuyện kỳ quặc", trend: "Đi làm công ty không em xin cho?", badge: "Thịnh hành MXH", example: "Đi làm công ty không em xin cho? Rảnh thế này nghĩ ra đủ trò" },
    { original: "Ngạc nhiên khó tin", trend: "Bà nói thiệt hả bà Thơ? / U là trùi", badge: "Khẩu ngữ phổ biến", example: "Bà nói thiệt hả bà Thơ? U là trùi chuyện động trời" },
    { original: "Chuyện thực sự kỳ lạ, hy hữu, siêu thực khó tin", trend: "Về kể không ai tin", badge: "Meme tình huống", example: "Chuyện hy hữu này về kể không ai tin thật" },
    { original: "Cùng tham gia / đồng tình", trend: "+1 máy", badge: "Khẩu ngữ phổ biến", example: "Mọi người sẵn sàng hết rồi, +1 máy không thì đứng ngoài đó" },
    { original: "Khít khao, sát rạt / Sát nút trong gang tấc", trend: "Sít rịt", badge: "Phương ngữ Nam Bộ", example: "Tới sát nút sít rịt luôn, xém xíu là trễ chuyến tàu" },
    { original: "Mệt mỏi uể oải", trend: "Hồi chiều mưa oải cả chưởng", badge: "Khẩu ngữ phổ biến", example: "Hồi chiều mưa dầm dề, oải cả chưởng chẳng muốn động tay chân" },
    { original: "Không ai hỏi mà tự nói", trend: "Ai hỏi?", badge: "Cà khịa đối thoại", example: "Ai hỏi mà huynh trả lời dài vậy?" },
    { original: "Nói xấu sau lưng", trend: "Nấu xói", badge: "Khẩu ngữ phổ biến", example: "Vừa quay lưng đi một cái là cả đám xúm lại nấu xói" },
    { original: "Thứ chưa đủ ấn tượng", trend: "Chưa đủ wow", badge: "Khẩu ngữ phổ biến", example: "Trông thì cũng được nhưng nói thật là chưa đủ wow" },
    { original: "Ảo tưởng về điều khó xảy ra", trend: "Delulu", badge: "Từ mượn phổ biến", example: "Thôi bớt delulu lại đi" },
    { original: "Kiểm tra xem đúng không", trend: "Check var", badge: "Thịnh hành MXH", example: "Để qua check var xem có bốc phét không" }
  ]
};

export const ZH_VI_NATURAL_TRANSLATION_GUIDE = {
  title: "📖 Bí Quyết Dịch Trung - Việt Chuẩn Văn Phong",
  subtitle: "Chống dịch cứng, thoát ly từng chữ, sắp xếp trật tự câu tự nhiên và giữ trọn hồn ngữ cảnh",
  rules: [
    {
      num: 1,
      title: "Hiểu đúng bản chất từ, đừng dịch từng chữ một",
      desc: "Tiếng Trung nhiều từ có nghĩa thay đổi theo ngữ cảnh, không dịch cứng theo từ điển. Đọc cả câu, cả đoạn, xác định ai nói, nói với ai, trong hoàn cảnh nào rồi mới dịch.",
      examples: [
        { term: "摇人 (dao nhân)", literal: "Lắc người", natural: "Gọi người đến hỗ trợ / người dẫn đường / gọi hội ứng cứu" },
        { term: "老大 (lão đại)", literal: "Anh lớn tuổi", natural: "Người đứng đầu / anh cả trong nhóm / đại ca chỉ huy" },
        { term: "舍不得 (xá bất đắc)", literal: "Không bỏ được", natural: "Nỡ lòng / thương tiếc / không đành lòng" }
      ]
    },
    {
      num: 2,
      title: "Sắp xếp lại câu cho hợp văn phong Việt",
      desc: "Cấu trúc Trung khác Việt, đừng đi theo thứ tự chữ. Nguyên tắc: Đưa trạng ngữ (thời gian, nơi chốn) ra vị trí tự nhiên trong tiếng Việt, giữ chủ ngữ + vị ngữ chính rõ ràng.",
      comparison: {
        source: "我昨天在商店见到他了 (Tôi hôm qua ở cửa hàng đã gặp anh ấy)",
        literal: "Tôi hôm qua ở cửa hàng đã gặp anh ấy",
        natural: "Tôi đã gặp anh ấy ở cửa hàng hôm qua"
      }
    },
    {
      num: 3,
      title: "Chọn từ phù hợp với cấp độ nói của nhân vật",
      desc: "Giữ cùng một giọng xuyên suốt nhân vật: nếu nữ chính dịu nhẹ thì dùng từ mềm mại; nhân vật cương nghị, quyền lực thì dùng từ mạnh mẽ, dứt khoát.",
      speechLevels: [
        { context: "Hội thoại hàng ngày", examples: "sợ à, thích lắm, mau đi thôi" },
        { context: "Cổ đại & Thú thế (Giao tiếp thông thường)", examples: "ta - ngươi ('Ngươi muốn làm gì?', 'Ta không tin ngươi')" },
        { context: "Cổ đại & Thú thế (Vợ chồng / Người yêu thân mật)", examples: "ta - chàng ('Chàng đừng lo, có ta ở đây'), ta - nàng ('Nàng nghỉ ngơi đi, để ta lo')" },
        { context: "Lịch sự, trang trọng", examples: "xin mời, rất tiếc, mong thông cảm" },
        { context: "Mạnh mẽ, ra lệnh", examples: "lập tức, mau chóng, đừng chờ đợi" },
        { context: "Thân mật hiện đại", examples: "anh ơi, em nhớ anh, mong anh đến" },
        { context: "Thô lỗ, giận dữ", examples: "mau tỉnh lại, đừng nói nhiều" }
      ]
    },
    {
      num: 4,
      title: "Xử lý tên riêng & tên địa danh nhất quán",
      desc: "Dùng phiên âm Hán-Việt chuẩn, giữ nguyên suốt toàn bộ nội dung: Thiên Tả, Thiên Hựu, Nam Lý, Chúc Tương Tương… Tránh đổi cách gọi (hôm gọi 'Anh Tả', mai gọi 'Tả ca') làm rối người đọc."
    },
    {
      num: 5,
      title: "Viết ra rồi đọc to — kiểm tra 'nói có tự nhiên không'",
      desc: "Đây là bước quan trọng nhất: Đọc thật to như đang nói chuyện ngoài đời, nếu chỗ nào lưỡi vấp, nghe gượng ép, văn dịch → viết lại ngay cho trôi chảy.",
      comparison: {
        literal: "Anh ấy không có nỡ để tôi chết",
        natural: "Anh có nỡ để tôi chết không?"
      }
    },
    {
      num: 6,
      title: "Một số cấu trúc thường gặp & cách dịch tự nhiên",
      desc: "Nhận diện mẫu câu tiếng Trung để chuyển dịch sang tiếng Việt tự nhiên thay vì dịch từ đối từ.",
      structures: [
        { pattern: "不是… 的", literal: "Không phải là…", natural: "Đâu phải… đâu / Không phải… đâu" },
        { pattern: "之所以… 是因为…", literal: "Lý do… là vì…", natural: "… là bởi vì… / Lý do… chính là…" },
        { pattern: "越来越…", literal: "Ngày càng… hơn", natural: "Ngày càng… / Càng ngày càng…" },
        { pattern: "连… 都…", literal: "Ngay cả… cũng…", natural: "Ngay cả… cũng… / Đến… còn không…" }
      ]
    },
    {
      num: 7,
      title: "Từ lóng / cách nói đặc thù → dịch theo ý, không theo chữ",
      desc: "Nắm bắt ngữ cảnh cụ thể để chuyển ngữ chính xác bản chất hành vi và cảm xúc:",
      specialSlangs: [
        { term: "无语 (vô ngữ)", literal: "Không lời", natural: "chẳng biết nói gì / cạn lời / im lặng ngơ ngác" },
        { term: "装 (trang)", literal: "Trang / lắp ráp", natural: "giả bộ / giả vờ / ngụy trang (giả bệnh, giả ngơ, giấu thân phận)" },
        { term: "搞定 (hảo định)", literal: "Làm xong định", natural: "giải quyết xong / xong xuôi rồi / ổn thỏa rồi" }
      ]
    }
  ],
  workflow: [
    { step: 1, title: "Đọc cả câu, cả đoạn", detail: "Hiểu rõ bối cảnh, ai đang nói và nói với ai" },
    { step: 2, title: "Viết ra bản nháp theo ý nghĩa", detail: "Không bám theo thứ tự chữ Hán" },
    { step: 3, title: "Sắp xếp lại cho mạch lạc", detail: "Đúng ngữ pháp Việt, đưa trạng ngữ về vị trí tự nhiên" },
    { step: 4, title: "Chọn từ phù hợp giọng nhân vật", detail: "Đúng cấp độ: mềm mại, trang trọng hay cương quyết" },
    { step: 5, title: "Đọc to kiểm tra ngữ điệu", detail: "Chỉnh lại ngay nếu nghe cứng hoặc vấp lưỡi" },
    { step: 6, title: "Giữ nhất quán tên gọi", detail: "Đồng bộ tên riêng và đại từ xưng hô suốt tác phẩm" }
  ],
  practiceList: [
    {
      source: "我昨天在商店见到他了。",
      note: "Đảo trật tự trạng ngữ thời gian & nơi chốn",
      expected: "Tôi đã gặp anh ấy ở cửa hàng hôm qua."
    },
    {
      source: "对方人太多了，快点摇人过来帮忙！",
      note: "摇人 = gọi người đến hỗ trợ / gọi hội",
      expected: "Đối phương đông người quá, mau gọi người đến hỗ trợ gấp!"
    },
    {
      source: "你舍得让我一个人去送死吗？",
      note: "舍得 = nỡ lòng nào",
      expected: "Anh nỡ lòng nào để một mình tôi đi nộp mạng sao?"
    },
    {
      source: "我真被他的这番操作整无语了。",
      note: "无语 = cạn lời / chẳng biết nói gì",
      expected: "Tôi thật sự cạn lời với pha xử lý này của hắn luôn."
    },
    {
      source: "别装了，从一开始我就知道是你。",
      note: "装 = giả vờ / giả bộ",
      expected: "Đừng giả vờ nữa, ngay từ đầu tôi đã biết là anh rồi."
    },
    {
      source: "这件棘手的事情我已经搞定了。",
      note: "搞定 = giải quyết xong / êm xuôi",
      expected: "Chuyện hóc búa này tôi đã giải quyết êm xuôi rồi."
    },
    {
      source: "这并不是钱的问题，而是原则问题。",
      note: "不是…的 = Đâu phải… đâu",
      expected: "Đây đâu phải là vấn đề tiền bạc đâu, mà là vấn đề nguyên tắc."
    },
    {
      source: "他之所以能挺过来，是因为心中有执念。",
      note: "之所以…是因为… = … là bởi vì…",
      expected: "Anh ấy vượt qua được chính là vì trong lòng còn có chấp niệm."
    },
    {
      source: "寒冬将至，这几天的天气越来越冷了。",
      note: "越来越… = Càng ngày càng…",
      expected: "Mùa đông sắp tới rồi, mấy ngày nay trời càng ngày càng lạnh."
    },
    {
      source: "这种显而易见的事情，连小孩子都明白。",
      note: "连…都… = Đến cả… còn…",
      expected: "Chuyện hiển nhiên như vậy, đến cả con nít còn hiểu nữa là."
    }
  ]
};