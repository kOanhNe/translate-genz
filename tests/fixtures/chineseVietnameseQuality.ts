import type { CharacterName, CharacterRelationship } from "../../src/types";

export interface TranslationQualityCase {
  id: string;
  source: string;
  reference: string;
  focus: string;
  novelGenre?: string;
  characterNames?: CharacterName[];
  characterRelationships?: CharacterRelationship[];
}

export const chineseVietnameseQuality: TranslationQualityCase[] = [
  {
    id: "negation",
    source: "我不是不想去，只是答应了她今天留下。",
    reference: "Không phải tôi không muốn đi, chỉ là tôi đã hứa với cô ấy hôm nay sẽ ở lại.",
    focus: "Giữ phủ định kép. Người kể đã hứa ở lại, không phải cô ấy."
  },
  {
    id: "question",
    source: "你不是答应过我，周五之前不告诉她吗？",
    reference: "Chẳng phải anh đã hứa với tôi sẽ không nói cho cô ấy biết trước thứ Sáu sao?",
    focus: "Giữ câu hỏi xác nhận, thời hạn và điều đã hứa."
  },
  {
    id: "quantity",
    source: "他差点把借来的三本书全弄丢了。",
    reference: "Anh ấy suýt làm mất cả ba cuốn sách mượn.",
    focus: "Sách suýt mất, chưa mất. Giữ đủ ba cuốn và chi tiết đi mượn."
  },
  {
    id: "time",
    source: "直到天黑他才回来，我已经在门口等了两个小时。",
    reference: "Mãi tới khi trời tối anh ấy mới về. Tôi đã đợi ở cửa suốt hai tiếng rồi.",
    focus: "Phân biệt người trở về với người đợi. Giữ thời lượng hai tiếng."
  },
  {
    id: "subject",
    source: "張嵐把傘遞給李薇，自己卻留在雨裡。",
    reference: "Trương Lam đưa ô cho Lý Vy, còn mình thì vẫn ở lại dưới mưa.",
    focus: "Đọc được phồn thể. Người ở lại là Trương Lam. Không tự gán giới tính."
  },
  {
    id: "humor",
    source: "他说干就干，结果忙了半天，发现压根没插电。",
    reference: "Anh ấy nói làm là làm. Cặm cụi mãi mới phát hiện ra còn chưa cắm điện.",
    focus: "Giữ cái hài ở chi tiết chưa cắm điện. Không bịa chuyện máy hỏng hoặc thay đổi thái độ."
  },
  {
    id: "story-rhythm",
    source: "林晚把伞往陆沉那边挪了挪，自己的肩头却湿了一片。陆沉看了一眼，没有说话。\n\n“你再往那边躲，我可真不管你了。”她小声说。",
    reference: "Lâm Vãn nhích ô về phía Lục Trầm. Vai áo cô thì đã ướt một mảng. Anh liếc nhìn, chẳng nói gì.\n\n“Cậu còn né sang bên đấy nữa là tớ mặc kệ thật đấy.” Cô nói khẽ.",
    focus: "Giữ đúng người nghiêng ô, người bị ướt và người lên tiếng. Tách câu theo nhịp Việt, giữ lời nhắc nhẹ và xuống đoạn cho lời thoại."
  },
  {
    id: "profanity-and-slang",
    source: "“妈的，你又反悔了？”她低声骂道。",
    reference: "“Mẹ kiếp, cậu lại quay xe à?” Cô chửi khẽ.",
    focus: "Giữ câu chửi và tiếng chửi khẽ. Người kia lại đổi ý. Giữ câu hỏi, tránh che từ hoặc tăng mức xúc phạm."
  },
  {
    id: "literal",
    source: "她抱起受伤的狗，把它送到医院检查血液。",
    reference: "Cô ấy bế con chó bị thương lên rồi đưa nó đến bệnh viện để xét nghiệm máu.",
    focus: "Giữ nghĩa đen của chó và máu. Không biến việc đi xét nghiệm thành hiến máu."
  },
  {
    id: "ocr-lookalike",
    source: "她朝门囗看了一眼，确认门外没人，才把信塞进抽屉。",
    reference: "Cô liếc ra cửa. Thấy bên ngoài vắng người, cô mới nhét lá thư vào ngăn kéo.",
    focus: "OCR nhầm 口 thành 囗 trong 门口. Giữ đúng người thực hiện và điều kiện chỉ cất thư sau khi biết bên ngoài vắng người."
  },
  {
    id: "ocr-missing-character",
    source: "“你不是跟我说好，今天不□诉他吗？”她压低了声音。",
    reference: "“Chẳng phải đã hứa với tôi hôm nay sẽ không nói cho anh ấy biết sao?” Cô hạ giọng.",
    focus: "Suy ra chữ 告 còn thiếu trong 告诉. Giữ câu hỏi chất vấn, người được giữ bí mật và chi tiết cô hạ giọng."
  },
  {
    id: "speaker-switch",
    source: "陈渊对天夏说：“我替你守着。”天夏摇摇头：“不用，你先进屋。”",
    reference: "Trần Uyên nói với Thiên Hạ: “Ta canh giúp nàng.” Thiên Hạ lắc đầu: “Không cần đâu, chàng vào nhà trước đi.”",
    focus: "Nhận ra đổi người nói giữa hai câu. Trần Uyên gọi Thiên Hạ là nàng, Thiên Hạ gọi Trần Uyên là chàng.",
    novelGenre: "ancient",
    characterNames: [
      { original: "陈渊", mapped: "Trần Uyên", thirdPerson: "chàng ấy" },
      { original: "天夏", mapped: "Thiên Hạ", thirdPerson: "nàng ấy" }
    ],
    characterRelationships: [
      { id: "tran-uyen-thien-ha", personA: "Trần Uyên", personB: "Thiên Hạ", personAOriginal: "陈渊", personBOriginal: "天夏",
        aToB: "ta - nàng", bToA: "ta - chàng", source: "manual" }
    ]
  },
  {
    id: "wordplay",
    source: "工资没涨，血压倒是涨了。",
    reference: "Lương thì chẳng tăng, huyết áp lại tăng rồi đấy.",
    focus: "Giữ phép lặp 涨 và sự trớ trêu giữa lương với huyết áp. Không biến lời tự giễu thành chẩn đoán bệnh."
  },
  {
    id: "srt-continuation",
    source: "41\n00:00:12,100 --> 00:00:13,600\n我不是不想去，\n\n42\n00:00:13,700 --> 00:00:16,700\n只是答应了妈妈今天留下。\n",
    reference: "41\n00:00:12,100 --> 00:00:13,600\nKhông phải tôi không muốn đi,\n\n42\n00:00:13,700 --> 00:00:16,700\nchỉ là tôi đã hứa với mẹ hôm nay sẽ ở lại.\n",
    focus: "Câu phủ định kép kéo qua hai mốc. Nối nghĩa rồi chia lại theo hai vế, giữ nguyên số thứ tự và thời gian. Người kể là người hứa ở lại."
  },
  {
    id: "srt-speaker-boundary",
    source: "8\n00:00:15,100 --> 00:00:16,500\n- 你不是答应我，\n\n9\n00:00:16,500 --> 00:00:18,400\n周五前不告诉她吗？\n\n10\n00:00:18,450 --> 00:00:20,300\n- 我没告诉她。\n",
    reference: "8\n00:00:15,100 --> 00:00:16,500\n- Chẳng phải anh đã hứa với tôi\n\n9\n00:00:16,500 --> 00:00:18,400\nsẽ không nói cho cô ấy trước thứ Sáu sao?\n\n10\n00:00:18,450 --> 00:00:20,300\n- Tôi đâu có nói cho cô ấy.\n",
    focus: "Mục 8 và 9 là một câu hỏi, mục 10 đổi người nói. Giữ mốc thứ Sáu và hai dấu gạch đầu lời thoại."
  },
  {
    id: "no-invented-duration",
    source: "他听完，呆住了。",
    reference: "Nghe xong, anh sững người.",
    focus: "Ca hồi quy lỗi từng gợi ý “đứng hình mất 5 giây”. Chỉ giữ phản ứng sững người vì nguồn không nêu thời lượng."
  }
];
