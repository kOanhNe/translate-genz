export type StyleType = "professional" | "office" | "daily" | "genz" | "genz_us" | "cheeky_serious";

export type TrendIntensity = "off" | "light" | "balanced" | "bold";

export type EmotionalIntensity = "neutral" | "moderate" | "intense" | "dramatic";

export interface TrendSource {
  title: string;
  url: string;
  platform?: string;
  publishedAt?: string;
}

export interface TrendItem {
  id: string;
  term: string;
  vietnameseMeaning: string;
  englishMeaning: string;
  origin: string;
  exampleProfessional: string;
  exampleGenz: string;
  translationToEnglish: string;

  category?: "slang" | "meme" | "quote" | "idiom" | "nien_dai";

  useWhen?: string[];
  avoidWhen?: string[];
  emotionTags?: string[];
  speechActs?: string[];

  intensity?: 1 | 2 | 3 | 4 | 5;
  emotionalIntensity?: 1 | 2 | 3 | 4 | 5;
  rewritePatterns?: string[];
  zhCue?: RegExp;
  periodSafe?: boolean;

  platforms?: string[];
  sources?: TrendSource[];
  sourceUrls?: string[];

  firstSeenAt?: string;
  lastSeenAt?: string;
  status?: "emerging" | "hot" | "stable" | "cooling" | "expired" | "active" | "fading" | "deprecated";

  confidence?: number;
  freshnessScore?: number;

  attributedPerson?: string;
  exactQuote?: string;
  quoteVerified?: boolean;
}

export type Trend = TrendItem;

export interface HonorificTerm {
  original: string;
  mapped: string;
  type?: "kinship" | "honorific" | "third_person";
  note?: string;
  source?: "auto" | "manual";
}

// Bảng quan hệ xưng hô song phương (Ma trận xưng hô A xưng với B, B xưng với A dạng bảng tính Excel)
export interface CharacterRelationship {
  id: string;
  personA: string; // Tên nhân vật A (ví dụ: Lục Trầm hoặc A)
  personB: string; // Tên nhân vật B (ví dụ: Charlie hoặc B)
  personAOriginal?: string;
  personBOriginal?: string;
  aToB: string;    // A xưng hô với B (ví dụ: "tôi - cậu" hoặc "anh - em", "ta - ngươi")
  bToA?: string;   // B xưng hô ngược lại với A (ví dụ: "tôi - em" hoặc "tôi - anh")
  reverseManuallyCleared?: boolean;
  context?: string; // Bối cảnh / Quan hệ (ví dụ: "Đồng nghiệp", "Bạn thân", "Cấp trên - cấp dưới", "Vợ chồng", "Kẻ thù")
  note?: string;   // Ghi chú thêm
  source?: "manual" | "auto";
}

export type TranslationModelChoice = "auto" | "gemini" | `openai:${string}`;

export interface TranslationModelOption {
  value: TranslationModelChoice;
  label: string;
}

export interface TranslationModelUsed {
  provider: "gemini" | "openai";
  model: string;
}

export interface TranslateResponse {
  status: string;
  translatedText: string;
  explanation: string;
  modelsUsed?: TranslationModelUsed[];
  fallbackModel?: string;
  untranslatedLineCount?: number;
  detectedCharacters?: CharacterName[];
  detectedHonorifics?: HonorificTerm[];
  detectedRelationships?: CharacterRelationship[];
  detectedTerms?: StoryTerm[];
  recentCharacters?: string[];
  reviewStatus?: "checked" | "revised" | "incomplete";
  reviewChanges?: TranslationChange[];
  storyInsight?: string;
  plotSummaryUpdate?: string;
}

export interface TranslationChange {
  source: string;
  before: string;
  after: string;
}

export interface SlangWord {
  term: string;
  meaning: string;
}

export interface TrendifyResponse {
  status: string;
  resultText: string;
  slangUsed: SlangWord[];
}

export interface ExplainTrendResponse {
  status: string;
  data: {
    term: string;
    definition: string;
    origin: string;
    enProfessional: string;
    enSlang: string;
    exampleVn: string;
    exampleEn: string;
  };
}

export interface LiveTrendItem {
  id: string;
  term: string;
  type: "import" | "threads" | "tiktok" | "slang" | "meme";
  typeLabel: string;
  vietnameseMeaning: string;
  origin: string;
  contextOfUse: string;
  exampleSentence: string;
  sampleSourceText?: string;
  metaScore: number;
  freshnessTag: string;
  sources?: { title: string; url: string }[];
}

export interface LiveTrendsResponse {
  status: "success" | "error";
  lastUpdated: string;
  sourceType: "google_search" | "curated_fallback";
  total: number;
  trends: LiveTrendItem[];
  groundingSources?: { title: string; url: string }[];
  error?: string;
}

export type ContentSafetyMode = "faithful" | "advertiser_safe";

export const STORY_TERM_KINDS = {
  place: "Địa danh",
  school: "Trường học",
  scene: "Cảnh / sự kiện",
  organization: "Tổ chức",
  system: "Hệ thống / cấp bậc",
  item: "Vật phẩm / phần thưởng",
  other: "Thuật ngữ"
} as const;

export interface StoryTerm {
  original: string;
  mapped: string;
  kind: keyof typeof STORY_TERM_KINDS;
  note?: string;
  source?: "auto" | "manual";
}

export interface Story {
  id: string;
  name: string;
  genre: "none" | "auto" | "modern" | "ancient" | "beast" | "abo" | "nien_dai";
  pronoun: string;
  customPronoun: string;
  characters: CharacterName[];
  honorificTerms?: HonorificTerm[];
  characterRelationships?: CharacterRelationship[]; // Ma trận xưng hô Excel A xưng với B, B xưng với A
  glossary?: StoryTerm[];
  recentCharacters?: string[];
  storySummary?: string;
  storyLessons?: string[];
  lastLesson?: string;
  translationCount?: number;
  autoUpdateMemory?: boolean;
}

export interface ApiLog {
  id: string;
  timestamp: string;
  endpoint: string;
  status: number | string;
  message: string;
  type: "success" | "warn" | "error" | "info";
}

export interface TtsEmotionTag {
  tag: string;
  label: string;
  desc: string;
  icon: string;
  border: string;
}

export interface StoryNarrationPreset {
  label: string;
  text: string;
  icon: string;
  type: "intro" | "outro";
}

export interface CharacterName {
  original: string;
  mapped: string;
  role?: string;
  note?: string;
  aliases?: string[];
  thirdPerson?: string;
  aliasesManuallyEdited?: boolean;
  thirdPersonManuallyEdited?: boolean;
  source?: "auto" | "manual";
  manuallyEdited?: boolean;
  mappedManuallyEdited?: boolean;
  roleManuallyEdited?: boolean;
}

// Danh sách từ xưng hô, thân tộc, kính ngữ hoặc danh xưng ngôi thứ 3 (không phải tên riêng nhân vật)
export const KINSHIP_FAMILY_KEYWORDS = new Set([
  // Tiếng Việt — Gia đình & Thân tộc
  "cha", "mẹ", "bố", "ba", "má", "tía", "u", "bầm",
  "cha mẹ", "bố mẹ", "ba mẹ", "ba má", "phụ thân", "mẫu thân", "phụ mẫu",
  "phụ hoàng", "mẫu hậu", "phụ vương", "mẫu phi",
  "mẹ kế", "cha dượng", "bố dượng", "mẹ nuôi", "cha nuôi", "bố nuôi",
  "mẹ ruột", "cha ruột", "bố ruột", "mẹ đẻ", "cha đẻ", "bố đẻ",
  "mẹ chồng", "bố chồng", "cha chồng", "mẹ vợ", "bố vợ", "cha vợ",
  "a cha", "a mẹ", "a ba", "a ma", "a đa", "a nương", "a mã", "ngạch nương",
  "ông", "bà", "ông bà", "ông nội", "bà nội", "ông ngoại", "bà ngoại", "ông cố", "bà cố",
  "tổ phụ", "tổ mẫu", "ngoại tổ phụ", "ngoại tổ mẫu", "cụ ông", "cụ bà",
  "chú", "thím", "bác", "bác trai", "bác gái", "cô", "dì", "cậu", "mợ", "dượng",
  "chú thím", "cô chú", "ông chú", "bà thím",
  "thúc thúc", "thẩm thẩm", "đại bá", "nhị thúc", "tam thúc", "tứ thúc",
  "bá phụ", "bá mẫu", "thúc phụ", "thúc mẫu", "cô mẫu", "cữu cữu", "cữu mẫu", "di nương",
  "huynh", "đệ", "tỷ", "muội", "huynh trưởng", "huynh đệ", "tỷ muội",
  "anh trai", "chị gái", "em trai", "em gái", "anh cả", "chị cả", "em út", "anh em", "chị em",
  "đại ca", "nhị ca", "tam ca", "muội muội", "tỷ tỷ", "ca ca", "đệ đệ",
  "a huynh", "a tỷ", "a đệ", "a muội", "a ca",
  "biểu ca", "biểu muội", "biểu tỷ", "biểu đệ", "anh họ", "chị họ", "em họ",
  "chị dâu", "anh rể", "em dâu", "em rể", "đại tẩu", "nhị tẩu", "tẩu tử", "tẩu tẩu", "tỷ phu", "muội phu",
  "chồng", "vợ", "vợ chồng", "ông xã", "bà xã", "phu quân", "nương tử", "tướng công", "lão công", "lão bà",
  "bạn lữ", "thú phu", "thê chủ", "phu lang", "cô gia",
  "con trai", "con gái", "con rể", "con dâu", "cháu trai", "cháu gái",
  "cục cưng", "bảo bối", "bé yêu", "em yêu", "anh yêu",

  // Tiếng Anh / Từ vay mượn thân tộc & gọi thân mật
  "daddy", "mommy", "mummy", "dad", "mom", "mum", "papa", "mama",
  "father", "mother", "parent", "parents", "stepfather", "stepmother", "stepdad", "stepmom",
  "grandpa", "grandma", "grandfather", "grandmother", "granny", "nana",
  "bro", "brother", "sis", "sister", "uncle", "aunt", "auntie", "cousin",
  "husband", "wife", "hubby", "wifey", "spouse", "son", "daughter",
  "honey", "darling", "baby", "babe", "sweetheart",

  // Tiếng Trung (Giản thể & Phồn thể) — Gia đình & Thân tộc
  "爸", "爸爸", "老爸", "亲爸", "親爸", "继父", "繼父", "养父", "養父", "干爹", "乾爹",
  "妈", "妈妈", "媽", "媽媽", "老妈", "老媽", "亲妈", "親媽", "继母", "繼母", "养母", "養母", "干妈", "乾媽",
  "爹", "爹爹", "爹地", "亲爹", "親爹", "娘", "娘亲", "娘親", "妈咪", "媽咪",
  "父", "母", "父亲", "父親", "母亲", "母親", "父母", "爸妈", "爸媽", "爹娘",
  "阿爸", "阿妈", "阿媽", "阿爹", "阿娘", "阿玛", "阿瑪", "额娘", "額娘",
  "父皇", "母后", "父王", "母妃",
  "爷爷", "爺爺", "奶奶", "外公", "外婆", "姥爷", "姥爺", "姥姥",
  "祖父", "祖母", "外祖父", "外祖母", "太爷爷", "太爺爺", "太奶奶", "曾祖父", "曾祖母",
  "公公", "婆婆", "岳父", "岳母", "公婆",
  "叔叔", "婶婶", "嬸嬸", "婶娘", "嬸娘", "伯伯", "伯父", "伯母", "叔父", "叔母",
  "大伯", "二叔", "三叔", "四叔", "姑姑", "姑妈", "姑媽", "姑父",
  "舅舅", "舅妈", "舅媽", "姨", "姨妈", "姨媽", "姨母", "姨父", "阿姨",
  "大爷", "大爺", "大娘", "大妈", "大媽",
  "大哥", "二哥", "三哥", "四哥", "大姐", "二姐", "三姐", "四姐", "小妹", "小弟",
  "哥", "哥哥", "姐", "姐姐", "弟", "弟弟", "妹", "妹妹", "兄长", "兄長", "兄弟", "姐妹", "姊妹",
  "阿兄", "阿姐", "阿姊", "阿妹", "阿弟", "阿哥", "阿叔", "阿婶", "阿嬸",
  "表哥", "表姐", "表弟", "表妹", "堂哥", "堂姐", "堂弟", "堂妹",
  "大嫂", "二嫂", "嫂子", "嫂嫂", "姐夫", "妹夫", "弟妹", "弟媳", "姑爷", "姑爺",
  "老公", "老婆", "夫君", "娘子", "相公", "媳妇", "媳婦", "妻子", "丈夫", "伴侣", "伴侶", "兽夫", "獸夫", "雌主",
  "儿子", "兒子", "女儿", "女兒", "闺女", "閨女", "女婿", "儿媳", "兒媳", "孩子", "崽崽", "幼崽",
  "宝贝", "寶貝", "宝宝", "寶寶", "乖乖", "亲爱的", "親愛的"
]);

export const KINSHIP_HONORIFIC_KEYWORDS = new Set([
  ...KINSHIP_FAMILY_KEYWORDS,

  // Tiếng Việt — Kính ngữ, Chức danh, Vai vế chung
  "tiểu thư", "thiếu gia", "lão gia", "phu nhân", "tiên sinh",
  "cô nương", "công tử", "nha hoàn", "quản gia", "ông chủ", "bà chủ", "tài xế", "bác tài",
  "sư phụ", "sư tôn", "sư tổ", "sư bá", "sư thúc", "sư nương", "đồ đệ",
  "sư huynh", "sư đệ", "sư tỷ", "sư muội", "đại sư huynh", "đại sư tỷ", "nhị sư huynh", "nhị sư tỷ", "tiểu sư đệ", "tiểu sư muội",
  "thái thái", "lão thái thái", "lão phu nhân", "lão gia tử", "lão thái gia", "lão tổ", "lão tổ tông",
  "vương gia", "vương phi", "thế tử", "thế tử phi", "quận chúa", "huyện chúa", "công chúa", "trưởng công chúa", "phò mã",
  "hoàng tử", "thái tử", "thái tử phi", "hoàng hậu", "thái hậu", "hoàng thái hậu", "hoàng thượng",
  "hoàng huynh", "hoàng tỷ", "hoàng đệ", "hoàng muội", "hoàng thúc",
  "nương nương", "quý phi", "hiền phi", "thục phi", "đức phi", "hoàng quý phi", "phi tần", "tần phi",
  "hầu gia", "quận vương", "thân vương", "tướng quân", "đại tướng quân", "thừa tướng", "tể tướng", "quốc sư", "thái sư", "thái phó",
  "đại nhân", "điện hạ", "bệ hạ", "chủ nhân", "chủ tử", "chủ công", "chủ thượng", "thiếu chủ",
  "tông chủ", "chưởng môn", "môn chủ", "giáo chủ", "cốc chủ", "cung chủ", "thành chủ", "trang chủ", "lâu chủ", "các chủ", "điện chủ",
  "trưởng lão", "đại trưởng lão", "hộ pháp", "tôn thượng", "tiên tôn", "ma tôn", "đế tôn", "thần tôn", "thượng thần", "chân quân", "ma quân", "yêu vương", "yêu hoàng",
  "thầy", "thầy giáo", "cô giáo", "hiệu trưởng", "giáo sư", "tiền bối", "hậu bối", "đàn anh", "đàn chị", "đàn em",
  "lớp trưởng", "bạn học", "bạn cùng bàn", "bạn cùng phòng",
  "sếp", "tổng tài", "giám đốc", "chủ tịch", "trợ lý", "thư ký",
  "bác sĩ", "y tá", "đại phu", "ngự y", "thái y", "lang trung", "vu y", "tế tư", "đại tế tư", "tộc trưởng", "thủ lĩnh",
  "cảnh sát", "luật sư", "bảo mẫu", "vú nuôi", "ma ma", "công công", "thái giám",
  "thị vệ", "ám vệ", "hộ vệ", "cung nữ", "thị nữ", "tỳ nữ", "nô tài", "nô tỳ", "tiểu nhị", "chưởng quỹ",
  "đại lão", "lão đại", "lão nhị", "lão tam", "lão tứ", "đại thúc", "soái ca", "mỹ nữ",
  "tiểu tử", "nha đầu", "tiểu quỷ", "nhóc con", "bé con", "hệ thống", "ký chủ", "túc chủ",
  "tiểu từ tường", "tiểu từ tính", "tiểu thư tính", "giống cái nhỏ", "bé giống cái", "giống cái", "giống đực", "thư tính", "hùng tính", "thư thú", "hùng thú",

  // Tiếng Anh — Honorifics & Generic Titles
  "boss", "sir", "madam", "ma'am", "miss", "mister", "mr", "mrs", "ms",
  "master", "mistress", "teacher", "professor", "doctor", "doc", "nurse",
  "officer", "captain", "chief", "king", "queen", "prince", "princess",
  "lord", "lady", "duke", "duchess", "system", "host",

  // Tiếng Trung (Giản thể & Phồn thể) — Kính ngữ, Chức danh, Vai vế chung
  "小姐", "少爷", "少爺", "老爷", "老爺", "夫人", "先生", "太太", "老太太", "老夫人",
  "老爷子", "老爺子", "老太爷", "老太爺", "老祖", "老祖宗", "老头", "老頭", "老头子", "老頭子", "老太婆",
  "姑娘", "公子", "丫鬟", "丫环", "丫環", "管家", "总管", "總管", "管事", "老板", "老闆", "老板娘", "老闆娘",
  "师傅", "師傅", "师父", "師父", "师尊", "師尊", "师叔", "師叔", "师伯", "師伯", "师祖", "師祖", "师娘", "師娘",
  "徒弟", "师兄", "師兄", "师弟", "師弟", "师姐", "師姐", "师妹", "師妹",
  "大师兄", "大師兄", "大师姐", "大師姐", "二师兄", "二師兄", "二师姐", "二師姐", "小师妹", "小師妹", "小师弟", "小師弟",
  "老师", "老師", "校长", "校長", "教授", "学长", "學長", "学姐", "學姐", "学弟", "學弟", "学妹", "學妹",
  "前辈", "前輩", "后辈", "後輩", "同学", "同學", "同桌", "室友", "班长", "班長",
  "医生", "醫生", "大夫", "护士", "護士", "太医", "太醫", "御医", "御醫", "巫医", "巫醫",
  "祭司", "大祭司", "族长", "族長", "首领", "首領", "酋长", "酋長",
  "总裁", "總裁", "经理", "經理", "主任", "部长", "部長", "董事长", "董事長", "助理", "秘书", "秘書", "司机", "司機", "保镖", "保鏢",
  "保姆", "奶娘", "乳娘", "嬷嬷", "嬤嬤", "侍卫", "侍衛", "暗卫", "暗衛", "护卫", "護衛",
  "宫女", "宮女", "侍女", "婢女", "奴婢", "奴才", "小厮", "小廝", "掌柜", "掌櫃", "小二", "店小二", "伙计", "夥計",
  "王爷", "王爺", "王妃", "世子", "世子妃", "郡主", "公主", "长公主", "長公主", "驸马", "駙馬",
  "皇子", "太子", "太子妃", "皇后", "太后", "皇太后", "皇上", "娘娘", "贵妃", "貴妃", "皇贵妃", "皇貴妃", "嫔妃", "嬪妃",
  "皇兄", "皇姐", "皇弟", "皇妹", "皇叔",
  "大人", "殿下", "陛下", "主子", "主人", "主上", "主公", "少主",
  "宗主", "掌门", "掌門", "门主", "門主", "教主", "谷主", "宫主", "宮主", "城主", "庄主", "莊主", "阁主", "閣主", "楼主", "樓主",
  "长老", "長老", "大长老", "大長老", "护法", "護法", "尊上", "仙尊", "魔尊", "帝尊", "神尊", "上神", "真君", "魔君", "妖王", "妖皇",
  "将军", "將軍", "大将军", "大將軍", "丞相", "宰相", "尚书", "尚書", "太傅", "太师", "太師", "国师", "國師", "侯爷", "侯爺", "国公", "國公",
  "系统", "系統", "宿主", "大佬", "老大", "老二", "老三", "老四", "老五", "老六", "老七", "老八", "老九", "老十",
  "大叔", "帅哥", "帥哥", "美女", "小哥", "小姐姐", "小哥哥", "小姑娘", "小伙子", "小夥子", "小家伙", "小傢伙", "小鬼", "小屁孩",
  "小子", "丫头", "丫頭", "小丫头", "小丫頭", "小崽子", "小雌性", "雌性", "雄性", "雌兽", "雄兽", "雄崽", "雌崽"
]);

const POSSESSIVE_OR_VOCATIVE_KINSHIP_VI = /^(?:cha|mẹ|bố|ba|má|tía|ông|bà|anh|chị|em|chồng|vợ|daddy|mommy|mummy|dad|mom|papa|mama)\s+(?:ơi|à|ạ|nhé|nha|tôi|ta|anh|em|cô|cậu|nàng|chàng|hắn|nó|mình|con|của\s+\p{L}+)$/iu;
const POSSESSIVE_KINSHIP_ZH = /^[我你您他她它咱俺](?:们|們|家)?(?:的)?(?:爸|爸爸|妈|妈妈|媽|媽媽|爹|爹地|爹爹|娘|娘亲|娘親|妈咪|媽咪|哥|哥哥|姐|姐姐|弟|弟弟|妹|妹妹|爷|爷爷|爺爺|奶|奶奶|公公|婆婆|老公|老婆|夫君|娘子|相公|师父|师傅|師父|師傅|老师|老師|老板|老闆|主子|主人|儿子|兒子|女儿|女兒)$/u;
const POSSESSIVE_KINSHIP_EN = /^(?:my|your|his|her|our|their)\s+(?:dad|daddy|mom|mommy|mummy|mum|papa|mama|father|mother|parents|brother|sister|husband|wife|boss|master|teacher|doctor)$/iu;

function cleanKinshipCandidate(term: string): string {
  return memoryKey(term).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

export function isKinshipOrHonorificTerm(term: string): boolean {
  const cleaned = cleanKinshipCandidate(term);
  if (!cleaned) return false;
  return KINSHIP_HONORIFIC_KEYWORDS.has(cleaned) ||
    POSSESSIVE_OR_VOCATIVE_KINSHIP_VI.test(cleaned) ||
    POSSESSIVE_KINSHIP_ZH.test(cleaned) ||
    POSSESSIVE_KINSHIP_EN.test(cleaned);
}

export function inferHonorificType(original: string, mapped?: string): "kinship" | "honorific" {
  for (const value of [original, mapped || ""]) {
    const cleaned = cleanKinshipCandidate(value);
    if (!cleaned) continue;
    if (KINSHIP_FAMILY_KEYWORDS.has(cleaned) ||
        POSSESSIVE_OR_VOCATIVE_KINSHIP_VI.test(cleaned) ||
        POSSESSIVE_KINSHIP_ZH.test(cleaned) ||
        POSSESSIVE_KINSHIP_EN.test(cleaned)) {
      return "kinship";
    }
  }
  return "honorific";
}

export function memoryKey(value: string | undefined): string {
  return typeof value === "string" ? value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ") : "";
}

export function mergeStoryTerms(existing: StoryTerm[], incoming: StoryTerm[]): StoryTerm[] {
  const terms = new Map<string, StoryTerm>();
  for (const entry of [...existing, ...incoming]) {
    const key = memoryKey(entry?.original);
    if (!key || isBarePronoun(entry.original) || !memoryKey(entry.mapped)) continue;
    const saved = terms.get(key);
    if (saved && (saved.source !== "auto" || entry.source === "auto")) continue;
    terms.set(key, {
      ...entry,
      original: entry.original.trim(),
      mapped: entry.mapped.trim(),
      kind: Object.hasOwn(STORY_TERM_KINDS, entry.kind) ? entry.kind : "other",
      note: typeof entry.note === "string" ? entry.note.trim() || undefined : undefined
    });
  }
  const result = [...terms.values()];
  return result.length === existing.length && result.every((term, index) => {
    const prior = existing[index];
    return term.original === prior.original && term.mapped === prior.mapped && term.kind === prior.kind &&
      term.note === prior.note && term.source === prior.source;
  }) ? existing : result;
}

const BARE_PRONOUNS = new Set([
  "我", "你", "您", "他", "她", "它", "咱", "俺", "本人", "自己", "大家", "对方", "對方",
  "我们", "我們", "你们", "你們", "他们", "他們", "她们", "她們", "它们", "它們",
  "tôi", "tui", "tớ", "mình", "cậu", "bạn", "ta", "ngươi", "anh", "chị", "em", "chàng", "nàng",
  "hắn", "nó", "cô ấy", "anh ấy", "cậu ấy", "chàng ấy", "nàng ấy", "ả", "ả ta", "hắn ta", "họ"
]);

export function isBarePronoun(value: string): boolean {
  return BARE_PRONOUNS.has(memoryKey(value));
}

export function normalizeAliases(values: string[] | undefined, original: string): string[] {
  const used = new Set([memoryKey(original)]);
  const aliases: string[] = [];
  for (const value of Array.isArray(values) ? values : []) {
    const key = memoryKey(value);
    if (!key || used.has(key) || isBarePronoun(value) || isKinshipOrHonorificTerm(value)) continue;
    used.add(key);
    aliases.push(value.trim());
  }
  return aliases;
}

export function resolveCharacter(characters: CharacterName[], label: string): CharacterName | undefined {
  const key = memoryKey(label);
  if (!key) return;
  const exact = characters.filter((character) => memoryKey(character?.original) === key);
  if (exact.length) return exact.length === 1 ? exact[0] : undefined;
  const matches = characters.filter((character) =>
    memoryKey(character?.mapped) === key || (Array.isArray(character?.aliases) &&
      character.aliases.some((alias) => memoryKey(alias) === key))
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function mergeDetectedHonorifics(
  existingTerms: HonorificTerm[] = [],
  detectedTerms: HonorificTerm[] = []
): HonorificTerm[] {
  if (!Array.isArray(detectedTerms) || detectedTerms.length === 0) {
    return existingTerms || [];
  }

  const result = [...(existingTerms || [])];

  for (const det of detectedTerms) {
    const normOrig = memoryKey(det?.original);
    if (!normOrig || isBarePronoun(det.original) || !memoryKey(det.mapped)) continue;

    const existingIdx = result.findIndex(
      (item) => memoryKey(item.original) === normOrig
    );

    if (existingIdx !== -1) {
      if (!result[existingIdx].mapped && result[existingIdx].source !== "manual") {
        result[existingIdx] = {
          ...result[existingIdx],
          mapped: det.mapped.trim()
        };
      }
    } else {
      result.push({
        original: det.original.trim(),
        mapped: det.mapped.trim(),
        type: det.type || "kinship",
        note: typeof det.note === "string" ? det.note.trim() || undefined : undefined,
        source: "auto"
      });
    }
  }

  return result.length === existingTerms.length && result.every((term, index) => term === existingTerms[index])
    ? existingTerms : result;
}

export function mergeDetectedCharacters(
  existingCharacters: CharacterName[],
  detectedCharacters: CharacterName[]
): CharacterName[] {
  if (!Array.isArray(detectedCharacters) || detectedCharacters.length === 0) {
    return existingCharacters;
  }

  const result = [...existingCharacters];

  for (const det of detectedCharacters) {
    const key = memoryKey(det?.original);
    if (!key || isBarePronoun(det.original) || isKinshipOrHonorificTerm(det.original) ||
        isBarePronoun(det.mapped) || isKinshipOrHonorificTerm(det.mapped)) continue;
    const existing = result.find((item) => memoryKey(item.original) === key)
      || resolveCharacter(result, det.original);
    const aliases = normalizeAliases(det.aliases, existing?.original || det.original)
      .filter((alias) => !result.some((item) => item !== existing &&
        [item.original, item.mapped, ...(item.aliases || [])].some((name) => memoryKey(name) === memoryKey(alias))));
    const thirdPerson = typeof det.thirdPerson === "string" ? det.thirdPerson.trim() : "";

    if (existing) {
      const existingIdx = result.indexOf(existing);
      const isMappedLocked = existing.mappedManuallyEdited === true || existing.source === "manual";
      const isRoleLocked = existing.roleManuallyEdited === true;

      let updatedMapped = existing.mapped;
      if (!isMappedLocked) {
        if (
          !existing.mapped ||
          existing.mapped.trim() === "" ||
          memoryKey(existing.mapped) === memoryKey(existing.original)
        ) {
          if (det.mapped && det.mapped.trim()) {
            updatedMapped = det.mapped.trim();
          }
        }
      }

      let updatedRole = existing.role;
      if (!isRoleLocked) {
        const existingRoleTrim = (existing.role || "").trim();
        const detectedRoleClean = sanitizeVietnameseNote(det.role);

        const isExistingRoleUnclear =
          !existingRoleTrim ||
          existingRoleTrim === "Chưa rõ" ||
          existingRoleTrim.toLowerCase() === "unknown";
        const isDetectedRoleSpecific =
          detectedRoleClean &&
          detectedRoleClean !== "Chưa rõ" &&
          detectedRoleClean.toLowerCase() !== "unknown";

        if (isExistingRoleUnclear && isDetectedRoleSpecific) {
          updatedRole = detectedRoleClean;
        }
      }

      const updatedAliases = !existing.aliasesManuallyEdited && aliases.length
        ? normalizeAliases([...(existing.aliases || []), ...aliases], existing.original) : existing.aliases;
      const updatedThirdPerson = existing.thirdPersonManuallyEdited ? existing.thirdPerson : existing.thirdPerson || thirdPerson || undefined;
      if (existing.mapped === updatedMapped && existing.role === updatedRole && existing.thirdPerson === updatedThirdPerson &&
          (updatedAliases?.length || 0) === (existing.aliases?.length || 0)) continue;
      result[existingIdx] = {
        ...existing,
        mapped: updatedMapped,
        role: updatedRole,
        aliases: updatedAliases,
        thirdPerson: updatedThirdPerson
      };
    } else {
      const newOrig = det.original.trim();
      const newMapped = det.mapped?.trim() || newOrig;
      const newRole = sanitizeVietnameseNote(det.role) || "Chưa rõ";

      result.push({
        original: newOrig,
        mapped: newMapped,
        role: newRole,
        aliases: aliases.length ? aliases : undefined,
        thirdPerson: thirdPerson || undefined,
        source: "auto",
        manuallyEdited: false,
        mappedManuallyEdited: false,
        roleManuallyEdited: false,
      });
    }
  }

  return result.length === existingCharacters.length && result.every((item, index) => item === existingCharacters[index])
    ? existingCharacters : result;
}

// Hàm chuẩn hóa và chuyển đổi các từ ghi chú / vai trò / bối cảnh tiếng Anh sang Tiếng Việt chuẩn
export function sanitizeVietnameseNote(text: string | undefined): string {
  if (!text) return "";
  let s = text.trim();
  if (!s || s === "--") return "";

  // Bảng từ điển chuyển đổi các vai trò / quan hệ hay bị xuất hiện bằng tiếng Anh
  const dict: [RegExp, string][] = [
    [/\b(main protagonist|male protagonist|male lead)\b/gi, "Nam chính"],
    [/\b(female protagonist|female lead)\b/gi, "Nữ chính"],
    [/\b(protagonist|main character)\b/gi, "Nhân vật chính"],
    [/\b(antagonist|villain)\b/gi, "Phản diện"],
    [/\b(supporting character|supporting role|supporting)\b/gi, "Nhân vật phụ"],
    [/\b(best friend|close friend)\b/gi, "Bạn thân"],
    [/\b(friends?|friendship)\b/gi, "Bạn bè"],
    [/\b(companion|ally|comrade)\b/gi, "Đồng hành"],
    [/\b(colleagues?|coworkers?)\b/gi, "Đồng nghiệp"],
    [/\b(husband and wife|husband & wife|spouses?|married couple)\b/gi, "Vợ chồng/Bạn lữ"],
    [/\b(husband)\b/gi, "Chồng"],
    [/\b(wife)\b/gi, "Vợ"],
    [/\b(lovers?|sweetheart|dating)\b/gi, "Người yêu/Bạn lữ"],
    [/\b(mother and son|mother-son)\b/gi, "Mẹ con"],
    [/\b(father and son|father-son)\b/gi, "Cha con"],
    [/\b(mother and daughter|mother-daughter)\b/gi, "Mẹ con"],
    [/\b(father and daughter|father-daughter)\b/gi, "Cha con"],
    [/\b(parents?)\b/gi, "Cha mẹ"],
    [/\b(mother|mom)\b/gi, "Mẹ"],
    [/\b(father|dad)\b/gi, "Cha"],
    [/\b(son)\b/gi, "Con trai"],
    [/\b(daughter)\b/gi, "Con gái"],
    [/\b(child|baby|kid)\b/gi, "Con/Bé"],
    [/\b(siblings?|brothers? and sisters?)\b/gi, "Anh chị em"],
    [/\b(brothers?)\b/gi, "Huynh đệ/Anh em"],
    [/\b(sisters?)\b/gi, "Tỷ muội/Chị em"],
    [/\b(assistants?)\b/gi, "Trợ lý"],
    [/\b(managers?|supervisors?|boss)\b/gi, "Cấp trên/Quản lý"],
    [/\b(subordinates?|employees?)\b/gi, "Cấp dưới/Nhân viên"],
    [/\b(doctors?|physician)\b/gi, "Bác sĩ"],
    [/\b(masters?)\b/gi, "Sư phụ/Thiếu gia"],
    [/\b(servants?|maids?)\b/gi, "Người hầu/Nha hoàn"],
    [/\b(bodyguards?)\b/gi, "Vệ sĩ"],
    [/\b(teachers?|professors?)\b/gi, "Thầy cô giáo"],
    [/\b(students?)\b/gi, "Học sinh/Đồ đệ"],
    [/\b(passers?by|extras?)\b/gi, "Người qua đường"],
    [/\b(family|relatives?)\b/gi, "Gia đình/Người thân"],
    [/\b(partner)\b/gi, "Bạn lữ/Đối tác"],
    [/\b(enemies|enemy|rivals?)\b/gi, "Kẻ thù/Đối thủ"],
    [/\b(unknown|unclear)\b/gi, "Chưa rõ"],
    [/(?<!\p{L})(bé đực|be duc|con đực nhỏ)(?!\p{L})/giu, "Đệ đệ"],
    [/\b(younger brother|little brother|young brother)\b/gi, "Đệ đệ"],
    [/\b(older brother|elder brother|big brother)\b/gi, "Huynh trưởng/Ca ca"],
    [/\b(younger sister|little sister)\b/gi, "Muội muội"],
    [/\b(older sister|elder sister|big sister)\b/gi, "Tỷ tỷ"],
  ];

  for (const [pattern, replacement] of dict) {
    s = s.replace(pattern, replacement);
  }

  // Triệt để loại bỏ cụm từ 'bé đực' phản cảm, thay thế thành 'đệ đệ' chuẩn xác
  s = s.replace(/(?<!\p{L})bé đực(?!\p{L})/giu, "đệ đệ");
  s = s.replace(/(?<!\p{L})Bé đực(?!\p{L})/gu, "Đệ đệ");
  s = s.replace(/(?<!\p{L})BÉ ĐỰC(?!\p{L})/gu, "ĐỆ ĐỆ");

  // Quy định bắt buộc: 'Tiểu Từ Tường' hay 'tiểu từ tính' đều phải dịch là 'giống cái nhỏ'
  s = s.replace(/(?<!\p{L})tiểu từ tường(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu từ tường(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Từ Tường(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU TỪ TƯỜNG(?!\p{L})/gu, "GIỐNG CÁI NHỎ");

  s = s.replace(/(?<!\p{L})tiểu từ tính(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu từ tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Từ Tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU TỪ TÍNH(?!\p{L})/gu, "GIỐNG CÁI NHỎ");

  s = s.replace(/(?<!\p{L})tiểu thư tính(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu thư tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Thư Tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU THƯ TÍNH(?!\p{L})/gu, "GIỐNG CÁI NHỎ");

  return s.trim();
}

// Hàm chuẩn hóa chuỗi tên nhân vật / đại từ xưng hô, tự động đổi 'bé đực' -> 'đệ đệ' & 'tiểu từ tường'/'tiểu từ tính' -> 'giống cái nhỏ'
export function cleanNameOrPronoun(text: string | undefined): string {
  if (!text) return "";
  let s = text.trim();
  s = s.replace(/(?<!\p{L})bé đực(?!\p{L})/giu, "đệ đệ");
  s = s.replace(/(?<!\p{L})Bé đực(?!\p{L})/gu, "Đệ đệ");
  s = s.replace(/(?<!\p{L})BÉ ĐỰC(?!\p{L})/gu, "ĐỆ ĐỆ");

  // Chuẩn hóa 'tiểu từ tường' / 'tiểu từ tính' / 'tiểu thư tính' -> 'giống cái nhỏ'
  s = s.replace(/(?<!\p{L})tiểu từ tường(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu từ tường(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Từ Tường(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU TỪ TƯỜNG(?!\p{L})/gu, "GIỐNG CÁI NHỎ");

  s = s.replace(/(?<!\p{L})tiểu từ tính(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu từ tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Từ Tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU TỪ TÍNH(?!\p{L})/gu, "GIỐNG CÁI NHỎ");

  s = s.replace(/(?<!\p{L})tiểu thư tính(?!\p{L})/giu, "giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu thư tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})Tiểu Thư Tính(?!\p{L})/gu, "Giống cái nhỏ");
  s = s.replace(/(?<!\p{L})TIỂU THƯ TÍNH(?!\p{L})/gu, "GIỐNG CÁI NHỎ");
  return s;
}

// Tạo khóa chuẩn hóa 2 chiều không phân biệt thứ tự (A ↔ B)
export function getCanonicalPairKey(personA: string, personB: string): string {
  const a = memoryKey(personA);
  const b = memoryKey(personB);
  return JSON.stringify(a < b ? [a, b] : [b, a]);
}

export function resolveRelationshipCharacters(
  relationships: CharacterRelationship[],
  characters: CharacterName[]
): CharacterRelationship[] {
  return relationships.filter((relationship) => memoryKey(relationship?.personA) && memoryKey(relationship?.personB)).map((relationship) => {
    const a = resolveCharacter(characters, relationship.personAOriginal || relationship.personA);
    const b = resolveCharacter(characters, relationship.personBOriginal || relationship.personB);
    return {
      ...relationship,
      personA: a?.mapped || relationship.personA,
      personB: b?.mapped || relationship.personB,
      personAOriginal: a?.original || relationship.personAOriginal,
      personBOriginal: b?.original || relationship.personBOriginal
    };
  });
}

export function deduplicateRelationships(list: CharacterRelationship[]): {
  deduped: CharacterRelationship[];
  mergedCount: number;
} {
  if (!Array.isArray(list) || list.length === 0) {
    return { deduped: [], mergedCount: 0 };
  }

  const map = new Map<string, CharacterRelationship>();
  let mergedCount = 0;

  for (const item of list) {
    if (!memoryKey(item?.personA) || !memoryKey(item?.personB) || !memoryKey(item?.aToB)) continue;
    const a = item.personAOriginal || item.personA;
    const b = item.personBOriginal || item.personB;
    if (memoryKey(a) === memoryKey(b)) continue;

    const pairKey = getCanonicalPairKey(a, b);
    const current = {
      ...item,
      personA: item.personA.trim(),
      personB: item.personB.trim(),
      aToB: item.aToB.trim(),
      bToA: item.bToA?.trim() || undefined,
      context: item.context?.trim() || undefined,
      note: item.note?.trim() || undefined
    };
    const existing = map.get(pairKey);
    if (!existing) {
      map.set(pairKey, current);
      continue;
    }

    mergedCount++;
    const preferred = existing.source === "auto" && current.source !== "auto" ? current : existing;
    const other = preferred === existing ? current : existing;
    const sameDirection = memoryKey(preferred.personAOriginal || preferred.personA) === memoryKey(other.personAOriginal || other.personA);
    const reverse = preferred.bToA || (preferred.reverseManuallyCleared ? undefined : sameDirection ? other.bToA : other.aToB);
    if (preferred.source !== "auto" && other.source === "auto") {
      map.set(pairKey, reverse === preferred.bToA ? preferred : { ...preferred, bToA: reverse });
    } else {
      map.set(pairKey, {
        ...preferred,
        bToA: reverse,
        context: preferred.context || other.context,
        note: preferred.note || other.note
      });
    }
  }

  return { deduped: Array.from(map.values()), mergedCount };
}

// Hàm gộp các quan hệ xưng hô phát hiện tự động vào danh sách quan hệ hiện có (chống trùng lặp 2 chiều)
export function mergeDetectedRelationships(
  existing: CharacterRelationship[],
  detected: CharacterRelationship[],
  characters: CharacterName[] = []
): CharacterRelationship[] {
  if (!detected?.length) return existing;
  const combined = resolveRelationshipCharacters([...existing, ...detected], characters);
  const { deduped } = deduplicateRelationships(combined);
  const keys = ["id", "personA", "personB", "personAOriginal", "personBOriginal", "aToB", "bToA", "reverseManuallyCleared", "context", "note", "source"] as const;
  return deduped.length === existing.length &&
    deduped.every((row, index) => keys.every((key) => row[key] === existing[index][key])) ? existing : deduped;
}

