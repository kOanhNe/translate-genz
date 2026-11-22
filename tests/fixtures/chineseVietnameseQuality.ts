export const chineseVietnameseQuality = [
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
  }
];
