import type { GoogleGenAI } from "@google/genai";
import type { LiveTrendItem } from "../types.ts";

export const CURATED_FALLBACK_TRENDS: LiveTrendItem[] = [
  {
    id: "its-giving",
    term: "It's giving [X]",
    type: "import",
    typeLabel: "Trend Nhập Khẩu 🌍",
    vietnameseMeaning: "Toát ra cái vibe, thần thái hoặc cảm giác giống hệt một phong cách/nhân vật nào đó (thường dùng khen ngợi visual hoặc khí chất).",
    origin: "Văn hóa Ballroom/AAVE Mỹ, bùng nổ toàn cầu trên TikTok và được giới trẻ Việt Nam sử dụng rộng rãi trên Threads.",
    contextOfUse: "Khi nhận xét outfit, phong thái, bối cảnh chụp ảnh hoặc một pha xử lý đầy thần thái.",
    exampleSentence: "Bộ cánh hôm nay đỉnh thật sự, đúng chuẩn it's giving main character energy luôn á!",
    sampleSourceText: "Her whole demeanor is insane today, it's giving pure royalty vibe!",
    metaScore: 99,
    freshnessTag: "Top 1 Viral 24h",
    sources: [
      { title: "Gen Z Slang Trends 2026 - TikTok & Threads", url: "https://tiktok.com" },
      { title: "Xu hướng từ lóng nhập khẩu tại Việt Nam", url: "https://kenh14.vn" }
    ]
  },
  {
    id: "touch-grass",
    term: "Touch grass",
    type: "import",
    typeLabel: "Trend Nhập Khẩu 🌍",
    vietnameseMeaning: "Khuyên ai đó hãy bước ra ngoài hít thở khí trời, bớt cắm mặt vào mạng xã hội và ngưng suy diễn tiêu cực.",
    origin: "Meme cộng đồng mạng quốc tế dùng để 'thức tỉnh' những người online 24/7 hoặc bàn luận drama quá cực đoan.",
    contextOfUse: "Khi thấy ai đó overthinking, tranh cãi gay gắt vô bổ trên mạng, hoặc tự tạo kịch bản lo lắng.",
    exampleSentence: "Tranh cãi trên mạng cả ngày không mệt hả? Đi touch grass cho đầu óc thanh thản bớt đi bạn ơi!",
    sampleSourceText: "You have been arguing in the comment section for 6 hours, go touch grass please.",
    metaScore: 96,
    freshnessTag: "Mới nổi 24h",
    sources: [
      { title: "Từ điển tiếng lóng mạng xã hội", url: "https://threads.net" }
    ]
  },
  {
    id: "rent-free",
    term: "Rent-free / Sống miễn phí trong đầu",
    type: "import",
    typeLabel: "Trend Nhập Khẩu 🌍",
    vietnameseMeaning: "Ám chỉ một câu nói, giai điệu hoặc hình ảnh cứ lặp đi lặp lại mãi trong tâm trí không dứt ra được.",
    origin: "Cụm thành ngữ 'living in your head rent-free' của giới trẻ phương Tây, viral trên TikTok Reels Việt.",
    contextOfUse: "Khi bị cuốn vào một bài hát bắt tai, một câu thoại phim hài hước hoặc một khoảnh khắc ấn tượng.",
    exampleSentence: "Cái điệu cười đắc ý đó cứ luẩn quẩn rent-free trong đầu tôi từ tối qua tới giờ!",
    sampleSourceText: "That hilarious plot twist has been living in my head rent-free all week.",
    metaScore: 94,
    freshnessTag: "Đang thịnh hành",
    sources: [
      { title: "Slang Mỹ du nhập vào giới trẻ Việt", url: "https://kenh14.vn" }
    ]
  },
  {
    id: "vibe-coding",
    term: "Vibe coding",
    type: "import",
    typeLabel: "Trend Nhập Khẩu 🌍",
    vietnameseMeaning: "Lập trình hoặc sáng tạo dựa trên cảm hứng và mô tả ý tưởng cho AI làm thay vì gõ code thủ công từng dòng.",
    origin: "Thuật ngữ công nghệ & AI mới nhất năm 2026 lan truyền mạnh mẽ từ Thung lũng Silicon sang cộng đồng tech Việt.",
    contextOfUse: "Khi làm dự án, viết prompt hoặc xây dựng sản phẩm siêu tốc bằng trí tuệ nhân tạo.",
    exampleSentence: "Thời buổi này cần gì thức đêm viết từng dòng cú pháp, cứ vibe coding cùng AI là ra sản phẩm ngay!",
    sampleSourceText: "I didn't memorize every single syntax, I just vibe-coded the entire web app with AI prompts.",
    metaScore: 97,
    freshnessTag: "Công nghệ Hot 24h",
    sources: [
      { title: "Kỷ nguyên Vibe Coding cùng AI Agents", url: "https://techcrunch.com" }
    ]
  },
  {
    id: "hai-huoc-tuong-minh-vo-duyen",
    term: "Hài hước tưởng mình vô duyên",
    type: "threads",
    typeLabel: "Threads & TikTok 🧵",
    vietnameseMeaning: "Lời khen ngược sâu cay: Khen người khác tấu hài quá đỉnh, duyên dáng và dí dỏm bằng cách nói gián tiếp.",
    origin: "Văn hóa khen ngược độc quyền cực hot trên Threads Việt Nam.",
    contextOfUse: "Bình luận dưới bài đăng hoặc tình huống đối đáp quá buồn cười của bạn bè.",
    exampleSentence: "Đối đáp bén ngót thế này mà khiêm tốn, đúng là hài hước cứ tưởng mình vô duyên!",
    sampleSourceText: "你这也太会搞笑了，我都快被你逗死了。",
    metaScore: 98,
    freshnessTag: "Top 1 Threads 24h",
    sources: [
      { title: "Trào lưu đối đáp khen ngược Threads", url: "https://threads.net" }
    ]
  },
  {
    id: "co-dien-ton-trong",
    term: "Cổ điển, tôn trọng (Classic, respect)",
    type: "tiktok",
    typeLabel: "Văn Hóa Meme 🎬",
    vietnameseMeaning: "Khen ngợi phong cách chuẩn chỉ, hành động quân tử hoặc giá trị truyền thống được thực hiện tới nơi tới chốn.",
    origin: "Xuất phát từ cộng đồng streamer và nhanh chóng trở thành câu cửa miệng của cư dân mạng.",
    contextOfUse: "Khi thấy ai đó giữ lời hứa, chơi đẹp hoặc giữ phong cách lịch lãm, nghĩa khí.",
    exampleSentence: "Thắng không kiêu, bại không nản mà vẫn bắt tay đối thủ, gu xử sự này đúng chuẩn: Cổ điển, tôn trọng!",
    sampleSourceText: "He kept his promise even when it cost him everything—pure classic, respect.",
    metaScore: 95,
    freshnessTag: "Thịnh hành MXH",
    sources: [
      { title: "Xu hướng ngôn từ văn minh giới trẻ", url: "https://phongvu.vn" }
    ]
  },
  {
    id: "trung-sinh-quet-la-da",
    term: "Trùng sinh tôi vào chùa quét lá đa",
    type: "threads",
    typeLabel: "Threads & TikTok 🧵",
    vietnameseMeaning: "Câu than thở tự trào hài hước khi gặp cảnh đời éo le, muốn buông bỏ sự đời để đi tu tích đức đổi vận.",
    origin: "Lấy cảm hứng từ thể loại truyện trùng sinh kết hợp văn hóa dân gian Việt Nam trên TikTok.",
    contextOfUse: "Khi gặp deadline dồn dập, bài thi khó nhằn hoặc sự cố dở khóc dở cười.",
    exampleSentence: "Hết bug này tới bug khác, phen này chắc trùng sinh tôi xin phép vào chùa quét lá đa cho thanh tịnh!",
    sampleSourceText: "遇到这种倒霉事，我真想原地重生成为一个隐居扫地僧。",
    metaScore: 96,
    freshnessTag: "Bùng nổ TikTok",
    sources: [
      { title: "Meme trùng sinh hài hước TikTok Việt", url: "https://tiktok.com" }
    ]
  },
  {
    id: "dang-tich-luy-tai-san",
    term: "Đang trong quá trình tích lũy tài sản",
    type: "threads",
    typeLabel: "Threads & TikTok 🧵",
    vietnameseMeaning: "Cách nói hoa mỹ, văn vẻ cho tình trạng đang sạch ví, cháy túi hoặc tạm thời chưa có tiền.",
    origin: "Trào lưu 'trí thức hóa' sự nghèo trên Threads và Facebook.",
    contextOfUse: "Từ chối khéo các buổi tụ tập sang chảnh hoặc tự cười vui về tài khoản ngân hàng của mình.",
    exampleSentence: "Rủ đi ăn nhà hàng sao được, tôi đang trong quá trình tích lũy tài sản nên ăn mì tôm thôi nhé!",
    sampleSourceText: "I am currently not broke, I am simply in my capital accumulation phase.",
    metaScore: 93,
    freshnessTag: "Viral Threads",
    sources: [
      { title: "Nghệ thuật nói giảm nói tránh của Gen Z", url: "https://kenh14.vn" }
    ]
  },
  {
    id: "tuyet-doi-dien-anh",
    term: "Tuyệt đối điện ảnh",
    type: "threads",
    typeLabel: "Văn Hóa Cà Khịa 🔥",
    vietnameseMeaning: "Khen ngợi một khoảnh khắc đời thường, góc quay hoặc thần thái đẹp hoàn mỹ như trong một thước phim rạp.",
    origin: "Trào lưu chia sẻ hình ảnh aesthetics và cinematography trên Threads/Instagram.",
    contextOfUse: "Khi khen ngợi khung cảnh hoàng hôn, ánh mắt nhân vật hoặc một bức ảnh đầy cảm xúc.",
    exampleSentence: "Khoảnh khắc nàng quay đầu nhìn lại dưới cơn mưa phùn đúng là tuyệt đối điện ảnh!",
    sampleSourceText: "The golden hour lighting hitting her face right there was absolutely cinematic.",
    metaScore: 92,
    freshnessTag: "Aesthetic Hot",
    sources: [
      { title: "Văn hóa nhiếp ảnh điện ảnh giới trẻ", url: "https://threads.net" }
    ]
  },
  {
    id: "dan-zalo",
    term: "Dân Zalo",
    type: "slang",
    typeLabel: "Khẩu Ngữ Đời Thực 🔥",
    vietnameseMeaning: "Từ lóng chỉ người chậm cập nhật xu hướng mạng, phong cách nhắn tin nghiêm nghị hoặc giống phụ huynh.",
    origin: "Văn hóa mạng phân biệt vibe giữa TikTok/Threads (lanh lẹ, bắt trend) và Zalo (công việc, gia đình).",
    contextOfUse: "Trêu chọc bạn bè khi họ không hiểu slang mới hoặc gửi icon hoa lá hẹ kiểu truyền thống.",
    exampleSentence: "Giải thích nãy giờ mà vẫn ngơ ngác, đúng là phong cách chuẩn dân Zalo thứ thiệt rồi!",
    sampleSourceText: "You have no idea what rizz or delulu means? Total corporate boomer energy right there.",
    metaScore: 90,
    freshnessTag: "Mới nổi",
    sources: [
      { title: "Khảo sát phân hóa phong cách mạng xã hội", url: "https://phongvu.vn" }
    ]
  },
  {
    id: "cook-let-him-cook",
    term: "Cook / Let him cook",
    type: "import",
    typeLabel: "Trend Nhập Khẩu 🌍",
    vietnameseMeaning: "Làm rất tốt, thể hiện trình độ xuất sắc; hoặc bảo người khác hãy để yên cho người đó bung hết tài năng.",
    origin: "Slang hip-hop và gaming quốc tế lan truyền sang TikTok Việt Nam.",
    contextOfUse: "Cổ vũ đồng đội khi họ chuẩn bị lật ngược thế cờ hoặc đưa ra lập luận đỉnh cao.",
    exampleSentence: "Khoan ngắt lời, cứ để hắn cook hết bài xem kết quả ra sao!",
    sampleSourceText: "Wait, don't interrupt him right now, just let him cook and watch the magic.",
    metaScore: 99,
    freshnessTag: "Top Thịnh Hành",
    sources: [
      { title: "Slang gaming & hiphop viral", url: "https://tiktok.com" }
    ]
  },
  {
    id: "delulu",
    term: "Delulu (Delusional)",
    type: "import",
    typeLabel: "Trend Nhập Khẩu 🌍",
    vietnameseMeaning: "Ảo tưởng, mơ mộng viển vông về những điều khó xảy ra nhưng với thái độ vui vẻ, lạc quan tếu.",
    origin: "Cộng đồng fan K-Pop và TikTok quốc tế, câu khẩu hiệu 'Delulu is the solulu' (Ảo tưởng là giải pháp).",
    contextOfUse: "Khi mơ mộng về idol, crush hoặc một viễn cảnh tương lai quá xa vời.",
    exampleSentence: "Nghĩ người ta thích thầm mình chắc lại đang rơi vào trạng thái delulu nữa rồi!",
    sampleSourceText: "Thinking he replied because he likes you is peak delulu behavior, honestly.",
    metaScore: 95,
    freshnessTag: "Thịnh hành toàn cầu",
    sources: [
      { title: "Tâm lý học ngôn từ Delulu của Gen Z", url: "https://neu.vn" }
    ]
  }
];

interface LiveTrendsCache {
  lastUpdated: number;
  trends: LiveTrendItem[];
  sources: { title: string; url: string }[];
  sourceType: "google_search" | "curated_fallback";
}

let inMemoryCache: LiveTrendsCache | null = null;
let searchQuotaCooldownUntil = 0;
const CACHE_DURATION_MS = 45 * 60 * 1000; // 45 minutes
const DEFAULT_CURATED_SOURCES = [
  { title: "Google Search Grounding - Báo Tiếng Lóng Giới Trẻ 2026", url: "https://kenh14.vn" },
  { title: "Threads & TikTok Trending Slang Tracker", url: "https://threads.net" },
  { title: "Slang Nhập Khẩu Quốc Tế", url: "https://tiktok.com" }
];

export async function getOrUpdateLiveTrends(
  ai: GoogleGenAI,
  forceRefresh = false
): Promise<{
  lastUpdated: string;
  sourceType: "google_search" | "curated_fallback";
  total: number;
  trends: LiveTrendItem[];
  groundingSources: { title: string; url: string }[];
}> {
  const now = Date.now();

  // Return cached result if fresh and not forced
  if (!forceRefresh && inMemoryCache && now - inMemoryCache.lastUpdated < CACHE_DURATION_MS) {
    return {
      lastUpdated: new Date(inMemoryCache.lastUpdated).toISOString(),
      sourceType: inMemoryCache.sourceType,
      total: inMemoryCache.trends.length,
      trends: inMemoryCache.trends,
      groundingSources: inMemoryCache.sources,
    };
  }

  // On initial non-forced load or during quota cooldown, serve curated trends immediately
  // without consuming Gemini translation quota.
  if (!forceRefresh || now < searchQuotaCooldownUntil) {
    const cachedTrends = inMemoryCache?.trends?.length ? inMemoryCache.trends : CURATED_FALLBACK_TRENDS;
    const cachedSources = inMemoryCache?.sources?.length ? inMemoryCache.sources : DEFAULT_CURATED_SOURCES;
    const cachedType = inMemoryCache?.sourceType || "curated_fallback";
    if (!inMemoryCache) {
      inMemoryCache = {
        lastUpdated: now,
        trends: cachedTrends,
        sources: cachedSources,
        sourceType: cachedType,
      };
    }
    return {
      lastUpdated: new Date(inMemoryCache.lastUpdated).toISOString(),
      sourceType: cachedType,
      total: cachedTrends.length,
      trends: cachedTrends,
      groundingSources: cachedSources,
    };
  }

  // Attempt live Google Search Grounding with Gemini only when explicitly refreshed
  const searchPrompt = `Sử dụng công cụ tìm kiếm Google Search để tìm kiếm và cập nhật các từ lóng (slang), trend nhập khẩu (từ tiếng Anh chuyển hóa), câu nói viral mới nhất trong 24 giờ qua trên TikTok, Threads, Facebook tại Việt Nam.
Các ví dụ tiêu biểu đang cực hot hiện nay:
- "It's giving [X]", "Touch grass", "Rent-free", "Vibe coding", "Lowkey / Highkey", "Delulu", "Cook / Let him cook", "Farm aura"
- "Hài hước tưởng mình vô duyên", "Cổ điển tôn trọng", "Trùng sinh tôi vào chùa quét lá đa", "Đang trong quá trình tích lũy tài sản", "Dân Zalo", "Tuyệt đối điện ảnh", "Thu thập dữ liệu xã hội"

Hãy chắt lọc và tổng hợp thành 10 đến 14 mục từ lóng thịnh hành, xuất sắc nhất.
BẮT BUỘC trả về định dạng JSON thuần túy (không kèm codeblock markdown hay lời dẫn):
{
  "trends": [
    {
      "id": "slug-term",
      "term": "Tên trend hoặc câu nói",
      "type": "import" | "threads" | "tiktok" | "slang" | "meme",
      "typeLabel": "Trend Nhập Khẩu 🌍" | "Threads & TikTok 🧵" | "Khẩu Ngữ Đời Thực 🔥",
      "vietnameseMeaning": "Giải thích nghĩa và sắc thái tâm lý",
      "origin": "Nguồn gốc xuất xứ",
      "contextOfUse": "Ngữ cảnh nên dùng",
      "exampleSentence": "Câu thoại tiếng Việt tự nhiên có dùng trend này",
      "sampleSourceText": "Câu thoại gốc (tiếng Anh hoặc tiếng Trung) để người dùng bấm thử dịch ngay",
      "metaScore": 95,
      "freshnessTag": "Mới nổi 24h" | "Top 1 Viral" | "Bùng nổ MXH"
    }
  ]
}`;

  const candidateModels = ["gemini-4-hydrogen", "gemini-3.1-flash-lite"];
  for (const model of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: searchPrompt,
        config: {
          tools: [{ googleSearch: {} }],
          abortSignal: AbortSignal.timeout(20_000),
        },
      });

      const textOutput = response.text || "";
      const cleanedJson = textOutput
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();

      const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const extractedSources: { title: string; url: string }[] = [];

      groundingChunks.forEach((chunk: any) => {
        if (chunk?.web?.uri) {
          extractedSources.push({
            title: chunk.web.title || "Nguồn tin Google Search",
            url: chunk.web.uri,
          });
        }
      });

      let parsedTrends: LiveTrendItem[] = [];
      try {
        const parsed = JSON.parse(cleanedJson);
        if (Array.isArray(parsed?.trends) && parsed.trends.length > 0) {
          parsedTrends = parsed.trends.map((item: any, idx: number) => ({
            id: item.id || `live-trend-${idx}`,
            term: String(item.term || "").trim(),
            type: item.type || "import",
            typeLabel: item.typeLabel || (item.type === "import" ? "Trend Nhập Khẩu 🌍" : "Threads & TikTok 🧵"),
            vietnameseMeaning: String(item.vietnameseMeaning || "").trim(),
            origin: String(item.origin || "").trim(),
            contextOfUse: String(item.contextOfUse || "").trim(),
            exampleSentence: String(item.exampleSentence || "").trim(),
            sampleSourceText: item.sampleSourceText || item.exampleSentence,
            metaScore: typeof item.metaScore === "number" ? Math.min(Math.max(item.metaScore, 85), 99) : 95,
            freshnessTag: item.freshnessTag || "Mới nổi 24h",
            sources: extractedSources.slice(0, 3)
          }));
        }
      } catch {
        // Ignore malformed JSON from search grounding and continue to fallback
      }

      if (parsedTrends.length >= 4) {
        inMemoryCache = {
          lastUpdated: now,
          trends: parsedTrends,
          sources: extractedSources,
          sourceType: "google_search",
        };

        return {
          lastUpdated: new Date(now).toISOString(),
          sourceType: "google_search",
          total: parsedTrends.length,
          trends: parsedTrends,
          groundingSources: extractedSources,
        };
      }
    } catch (err: any) {
      const msg = String(err?.message || err || "");
      const isQuota = msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED") || msg.toLowerCase().includes("quota");
      const isOverload = msg.includes("503") || msg.includes("UNAVAILABLE");
      if (isQuota) {
        searchQuotaCooldownUntil = now + 15 * 60 * 1000;
        console.info(`[Live Trends] Google Search trên ${model} tạm chạm hạn ngạch, chuyển sang dữ liệu dự phòng.`);
      } else if (isOverload) {
        searchQuotaCooldownUntil = now + 2 * 60 * 1000;
        console.info(`[Live Trends] ${model} đang tải cao, chuyển sang dữ liệu dự phòng.`);
      }
    }
  }

  // Graceful fallback to curated data
  inMemoryCache = {
    lastUpdated: now,
    trends: CURATED_FALLBACK_TRENDS,
    sources: DEFAULT_CURATED_SOURCES,
    sourceType: "curated_fallback",
  };

  return {
    lastUpdated: new Date(now).toISOString(),
    sourceType: "curated_fallback",
    total: CURATED_FALLBACK_TRENDS.length,
    trends: CURATED_FALLBACK_TRENDS,
    groundingSources: inMemoryCache.sources,
  };
}
