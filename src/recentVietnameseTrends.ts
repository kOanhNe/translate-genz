import type { TrendItem } from "./types";

export const RECENT_VIETNAMESE_TRENDS: TrendItem[] = [
  {
    id: "du-an-ma",
    term: "dự án ma",
    vietnameseMeaning: "Trêu một kế hoạch háo hức vạch ra mà cứ trì hoãn hoặc mãi nằm trên giấy.",
    zhCue: /(?:计划|計劃|計畫|打算|说好|說好)[^。！？\n]{0,30}(?:一直没|一直沒|到现在还没|到現在還沒|光说不做|光說不做|搁置|擱置|纸上谈兵|紙上談兵)/u,
    avoidWhen: ["诈骗", "詐騙", "房地产", "房地產"],
    exampleProfessional: "Tụi mình lên kế hoạch đi biển từ năm ngoái mà tới giờ vẫn chưa đi.",
    exampleGenz: "Kèo đi biển từ năm ngoái thành dự án ma rồi, tới giờ tụi mình vẫn chưa đi.",
    englishMeaning: "",
    translationToEnglish: "",
    origin: "Tuổi Trẻ, 24/10/2026",
    sourceUrls: ["https://tuoitre.vn/hoa-sua-du-an-ma-thua-loi-khien-chi-em-me-met-gay-sot-trend-trong-tuan-100261023184833647.htm"],
    category: "slang", status: "hot", lastSeenAt: "2026-10-24"
  },
  {
    id: "bong-hoa-chua-no-2026",
    periodSafe: true,
    term: "bông hoa chưa nở",
    vietnameseMeaning: "Hình ảnh đùa về tiềm năng hoặc một cuộc lột xác sau khi từng bị xem thường.",
    zhCue: /(?:别小看|別小看|别瞧不起|別瞧不起)[^。！？\n]{0,32}(?:还没|還沒|潜力|潛力|开花|開花|以后|以後)|(?:还没开花|還沒開花|未开的花|未開的花)/u,
    exampleProfessional: "Đừng xem thường tôi khi tôi còn chưa kịp bộc lộ hết khả năng.",
    exampleGenz: "Đừng vội coi thường bông hoa chưa nở. Tôi còn chưa khoe hết khả năng đâu.",
    englishMeaning: "",
    translationToEnglish: "",
    origin: "Tuổi Trẻ, 02/11/2026",
    sourceUrls: ["https://tuoitre.vn/trend-dung-khinh-thuong-mot-bong-hoa-chua-no-la-gi-ma-soobin-duc-phuc-phuong-my-chi-du-100261101165409212.htm"],
    category: "meme", status: "hot", lastSeenAt: "2026-11-02"
  },
  {
    id: "bien-co-tinh-truong-2026",
    term: "biến cố tình trường chấn động",
    vietnameseMeaning: "Kiểu tự trêu khi kể lại chuyện tình dở khóc dở cười. Chỉ dùng nếu người nói đã phóng đại hoặc tự giễu.",
    zhCue: /(?:分分合合|分了又复合|分了又復合|分手又复合|分手又復合)[^。！？\n]{0,32}(?:笑|离谱|離譜|灾难|災難|我都服了)/u,
    exampleProfessional: "Chia tay rồi lại quay về với nhau bao nhiêu lần. Tôi cũng chịu mình thật.",
    exampleGenz: "Biến cố tình trường chấn động: chia tay rồi quay lại bao nhiêu lần, tôi cũng cạn lời với mình.",
    englishMeaning: "",
    translationToEnglish: "",
    origin: "Tuổi Trẻ, 07/11/2026",
    sourceUrls: ["https://tuoitre.vn/hoa-nu-than-lua-trang-bang-ai-hoi-chi-em-khoc-thuong-cau-5-vao-bep-lam-mayonnaise-gay-sot-mang-xa-hoi-100261106190310629.htm"],
    category: "meme", status: "hot", lastSeenAt: "2026-11-07"
  },
  {
    id: "ke-hen-xin-nghe-2026",
    term: "kẻ hèn xin nghe",
    vietnameseMeaning: "Câu tự giễu khi nghe điện thoại, thường là một người đùa rằng mình lép vế trước bạn đời.",
    zhCue: /(?:老婆|媳妇|媳婦)[^。！？\n]{0,32}(?:打电话|打電話|来电|來電)[^。！？\n]{0,28}(?:不敢|小的|遵命)|(?:喂|接电话|接電話)[^。！？\n]{0,24}(?:小的|夫人有何吩咐)/u,
    exampleProfessional: "Alo, anh nghe đây. Em dặn gì anh cũng nghe.",
    exampleGenz: "Alo, kẻ hèn xin nghe. Em dặn gì anh cũng nghe.",
    englishMeaning: "",
    translationToEnglish: "",
    origin: "Tuổi Trẻ, 14/11/2026",
    sourceUrls: ["https://tuoitre.vn/mot-ngay-tram-ho-mot-doi-doi-ta-trai-tim-co-bap-va-loat-trend-gay-sot-mang-xa-hoi-tuan-qua-100261113095909931.htm"],
    category: "quote", status: "hot", lastSeenAt: "2026-11-14"
  },
  {
    id: "giua-anh-va-tinh-bot-2026",
    term: "giữa anh và tinh bột, em chọn ai?",
    vietnameseMeaning: "Khuôn thử lòng đùa giữa người yêu và món ăn. Chỉ dùng khi câu gốc có hai lựa chọn và giọng trêu.",
    zhCue: /(?:我和|他和|她和)[^。！？\n]{0,16}(?:碳水|米饭|米飯|奶茶|甜点|甜點)[^。！？\n]{0,14}(?:选谁|選誰|选哪个|選哪個|二选一|二選一)/u,
    exampleProfessional: "Giữa anh và trà sữa, em sẽ chọn cái nào?",
    exampleGenz: "Giữa anh và trà sữa, em chọn ai?",
    englishMeaning: "",
    translationToEnglish: "",
    origin: "35Express, 19/11/2026",
    sourceUrls: ["https://35express.org/trend-pt-keu-giua-anh-va-tinh-bot-em-chon-ai/"],
    category: "quote", status: "emerging", lastSeenAt: "2026-11-19"
  }
];
