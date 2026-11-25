import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { CHINESE_IDIOMS } from "./src/idiomData.ts";
import { NIEN_DAI_TRENDS } from "./src/nienDaiData.ts";
import { KHO_TREND_2026_ITEMS } from "./src/khoTrend2026Data.ts";
import { getOrUpdateLiveTrends } from "./src/services/liveTrendsService.ts";
import crypto from "crypto";
import { createTranslationMemory } from "./src/translationMemory.ts";
import { RECENT_VIETNAMESE_TRENDS } from "./src/recentVietnameseTrends.ts";
import {
  chineseGrammarHints, getReviewChanges, isCopiedChinese, readReviewedSubtitles, readReviewedText, readTranslationJson,
  REVIEW_INSTRUCTIONS, STORY_PROSE_INSTRUCTIONS, TranslationOutputError, type ReviewDecision, type ModelTranslationOutput
} from "./src/translationReview.ts";
import { allowsTrends, contentToneInstruction, groundedSlang, trendPassages, trendToneInstruction } from "./src/translationTone.ts";
import {
  type ContentSafetyMode,
  TrendItem,
  TrendIntensity,
  EmotionalIntensity,
  StyleType,
  type TranslateResponse,
  type TranslationChange,
  STORY_TERM_KINDS
} from "./src/types.ts";
import { setGlobalDispatcher, Agent } from "undici";

// Configure undici with high timeouts to resolve "Headers Timeout Errors" under Node.js fetch
setGlobalDispatcher(new Agent({
  headersTimeout: 300000,
  bodyTimeout: 300000,
  connectTimeout: 60000
}));

dotenv.config();

const CACHE_LIMIT = 8 * 1024 * 1024;
const translationCache = new Map<string, { result: TranslateResponse; bytes: number; expiresAt: number }>();
let cachedBytes = 0;

function deleteCachedTranslation(key: string) {
  const entry = translationCache.get(key);
  if (!entry) return;
  cachedBytes -= entry.bytes;
  translationCache.delete(key);
}

function cacheTranslation(key: string, result: TranslateResponse) {
  if (result.translatedText.length > 256_000) return;
  const bytes = Buffer.byteLength(JSON.stringify(result));
  if (bytes > CACHE_LIMIT / 8) return;
  deleteCachedTranslation(key);
  while (cachedBytes + bytes > CACHE_LIMIT || translationCache.size >= 150) {
    const oldest = translationCache.keys().next().value;
    if (oldest === undefined) break;
    deleteCachedTranslation(oldest);
  }
  translationCache.set(key, { result, bytes, expiresAt: Date.now() + 600_000 });
  cachedBytes += bytes;
}

const app = express();

function getTargetPort(): number {
  const portArgIdx = process.argv.indexOf("--port");
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const p = parseInt(process.argv[portArgIdx + 1], 10);
    if (!isNaN(p) && p > 0) return p;
  }
  return Number(process.env.PORT || 3000);
}
const PORT = getTargetPort();

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", port: PORT, timestamp: Date.now() });
});

app.get("/api/trends/live", async (req, res) => {
  try {
    const force = req.query.force === "true";
    const ai = getGeminiSDK();
    const data = await getOrUpdateLiveTrends(ai, force);
    res.json({
      status: "success",
      ...data
    });
  } catch (error: any) {
    console.error("[LIVE TRENDS ROUTE ERROR]", error);
    res.status(500).json({
      status: "error",
      message: String(error?.message || error)
    });
  }
});

let aiInstance: GoogleGenAI | null = null;
function getGeminiSDK(): GoogleGenAI {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("Chưa cấu hình GEMINI_API_KEY trong tệp .env.");
    }
    aiInstance = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return aiInstance;
}

const ENV_MODEL = process.env.GEMINI_MODEL?.trim();
const ENV_REVIEW_MODEL = process.env.GEMINI_REVIEW_MODEL?.trim();
const DEFAULT_GEMINI_MODEL = ENV_MODEL || "gemini-4-hydrogen";

const BASE_FALLBACKS = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite"
];
const FALLBACK_MODEL_SEQUENCE = (ENV_MODEL && !BASE_FALLBACKS.includes(ENV_MODEL) ? [ENV_MODEL, ...BASE_FALLBACKS] : BASE_FALLBACKS)
  .filter((m, idx, self) => Boolean(m) && self.indexOf(m) === idx);

function normalizeModelParams<T extends { model?: string; config?: Record<string, any> }>(params: T): T {
  const model = params.model || DEFAULT_GEMINI_MODEL;
  if (!params.config || !model.startsWith("gemini-4-")) return { ...params, model };
  const { temperature: _t, topP: _p, topK: _k, candidateCount: _c, ...restConfig } = params.config;
  return { ...params, model, config: restConfig };
}

const modelCooldownUntil = new Map<string, number>();

function getHealthyModel(requestedModel?: string): string {
  const now = Date.now();
  // 1. If requested model is healthy, use it
  if (requestedModel && (!modelCooldownUntil.has(requestedModel) || modelCooldownUntil.get(requestedModel)! <= now)) {
    return requestedModel;
  }
  // 2. If default model is healthy, use it
  if (!modelCooldownUntil.has(DEFAULT_GEMINI_MODEL) || modelCooldownUntil.get(DEFAULT_GEMINI_MODEL)! <= now) {
    return DEFAULT_GEMINI_MODEL;
  }
  // 3. Search fallback sequence for first healthy model
  for (const model of FALLBACK_MODEL_SEQUENCE) {
    if (!modelCooldownUntil.has(model) || modelCooldownUntil.get(model)! <= now) {
      return model;
    }
  }
  // 4. If all are in cooldown, pick model with earliest cooldown that is NOT locked by 24h daily quota (> 1h)
  let earliestModel = FALLBACK_MODEL_SEQUENCE[0];
  let earliestTime = Infinity;
  for (const model of FALLBACK_MODEL_SEQUENCE) {
    const cd = modelCooldownUntil.get(model) || 0;
    if (cd - now > 3600 * 1000) continue; // Skip 24h locked models
    if (cd < earliestTime) {
      earliestTime = cd;
      earliestModel = model;
    }
  }
  return earliestModel;
}

function formatAiErrorMessage(rawError: any): string {
  const errStr = String(rawError?.message || rawError || "");
  if (errStr.includes("limit: 20") || errStr.includes("PerDayPerProjectPerModel") || errStr.toLowerCase().includes("per day")) {
    return "Mô hình hiện tại đã đạt giới hạn 20 yêu cầu/ngày của gói miễn phí. Hệ thống đang tự động định tuyến sang mô hình dự phòng có hạn ngạch cao hơn (1,500 lượt/ngày).";
  }
  if (errStr.includes("503") || errStr.includes("high demand") || errStr.includes("UNAVAILABLE")) {
    return "Mô hình AI đang chịu tải cao tạm thời (503 High Demand). Đang tự động kết nối cụm máy chủ dự phòng...";
  }
  if (errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED") || errStr.includes("quota")) {
    const secMatch = errStr.match(/retry in ([\d\.]+)s/i) || errStr.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
    const sec = secMatch ? Math.ceil(parseFloat(secMatch[1])) : 15;
    return `Đang gửi yêu cầu hơi nhanh (chạm giới hạn lượt/phút của gói miễn phí). Vui lòng đợi ${Math.min(sec, 60)} giây để hạn ngạch tự động hồi phục.`;
  }
  try {
    const jsonMatch = errStr.match(/\{.*"error".*\}/s);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed?.error?.message) return parsed.error.message;
    }
  } catch {}
  return errStr;
}

async function generateContentWithRetry(ai: GoogleGenAI, params: any, initialDelay = 1000) {
  let attempt = 0;
  const maxAttempts = 8;
  params.model = getHealthyModel(params.model);
  const signal: AbortSignal | undefined = params.config?.abortSignal;

  while (true) {
    signal?.throwIfAborted();
    try {
      const response = await ai.models.generateContent(normalizeModelParams(params));
      if (params.model) modelCooldownUntil.delete(params.model);
      return response;
    } catch (error: any) {
      signal?.throwIfAborted();
      attempt++;
      const errStr = String(error?.message || error?.stack || error || "");
      const currentModel = params.model || DEFAULT_GEMINI_MODEL;

      let retrySeconds = 5;
      const secMatch = errStr.match(/retry in ([\d\.]+)s/i) || errStr.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
      if (secMatch) {
        retrySeconds = Math.ceil(parseFloat(secMatch[1]));
      }

      const isPerModelDailyLimit = errStr.includes("PerDayPerProjectPerModel") ||
                                   errStr.toLowerCase().includes("perdayperprojectpermodel") ||
                                   errStr.includes("limit: 20") ||
                                   retrySeconds > 3600;
      if (isPerModelDailyLimit) {
        console.warn(`[Gemini API] Model ${currentModel} reached free tier daily limit (${retrySeconds > 3600 ? retrySeconds + "s" : "limit: 20"}). Disabling for 24h.`);
        modelCooldownUntil.set(currentModel, Date.now() + 24 * 3600 * 1000);
      }

      const isDailyQuotaExhausted = (errStr.toLowerCase().includes("queries per day") ||
                                    errStr.toLowerCase().includes("per day")) &&
                                    !isPerModelDailyLimit;
      if (isDailyQuotaExhausted) {
        console.error(`[Gemini API Hard Quota Limit] Daily limit reached.`);
        throw new Error("Bạn đã dùng hết giới hạn lượt/ngày của API Key miễn phí hôm nay. Hạn ngạch sẽ được Google tự động làm mới vào ngày mai.");
      }

      const isDemandOverloaded = errStr.includes("503") || errStr.includes("UNAVAILABLE") ||
                                 errStr.includes("high demand") || errStr.includes("temporary") ||
                                 errStr.includes("overload") || errStr.includes("unavailable");
      const isQuotaLimit = errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED") ||
                           errStr.toLowerCase().includes("quota exceeded") ||
                           errStr.toLowerCase().includes("rate limit");
      const isModelNotFound = errStr.includes("404") || errStr.includes("NOT_FOUND") || errStr.includes("is not found");
      const isTransientNetwork = errStr.toLowerCase().includes("fetch failed") ||
                                 errStr.toLowerCase().includes("timeout") ||
                                 errStr.toLowerCase().includes("undici") ||
                                 errStr.toLowerCase().includes("socket") ||
                                 errStr.toLowerCase().includes("econnreset") ||
                                 errStr.toLowerCase().includes("etimedout");

      const isTransient = isDemandOverloaded || isQuotaLimit || isTransientNetwork || isModelNotFound;
      if (!isTransient) throw error;

      if (isModelNotFound) {
        console.warn(`[Gemini API] Model ${currentModel} not available (404). Disabling for 24h.`);
        modelCooldownUntil.set(currentModel, Date.now() + 24 * 3600 * 1000);
      } else if (isDemandOverloaded) {
        // High Demand 503: Set 45-second cooldown so subsequent chunks seamlessly use healthy models
        const cd = 45 * 1000;
        console.warn(`[Gemini API] Model ${currentModel} is experiencing high demand (503). Setting temporary cooldown for ${cd}ms.`);
        modelCooldownUntil.set(currentModel, Date.now() + cd);
      } else if (isQuotaLimit && !isPerModelDailyLimit) {
        const cd = Math.max(retrySeconds, 15) * 1000;
        console.warn(`[Gemini API] Model ${currentModel} hit rate limit (429, retry in ${retrySeconds}s). Switching to alternate model.`);
        modelCooldownUntil.set(currentModel, Date.now() + cd);
      }

      if (attempt >= maxAttempts) {
        console.error(`[Gemini API Status] All models and retries exhausted (${attempt} attempts).`);
        if (isDemandOverloaded) {
          throw new Error("Mô hình AI đang quá tải tạm thời (503 High Demand). Hệ thống đã tự động thử các cụm máy chủ dự phòng nhưng tất cả đều đang chịu tải cao. Vui lòng thử lại sau giây lát.");
        }
        throw error;
      }

      // Rotate to next healthy candidate
      let nextModel: string | null = null;
      for (const candidate of FALLBACK_MODEL_SEQUENCE) {
        if (candidate === currentModel) continue;
        const cooldown = modelCooldownUntil.get(candidate);
        if (!cooldown || cooldown <= Date.now()) {
          nextModel = candidate;
          break;
        }
      }

      // If all other models are in cooldown, pick the one that has cooled down longest under 1h
      if (!nextModel) {
        let bestCandidate: string | null = null;
        let earliestCd = Infinity;
        for (const candidate of FALLBACK_MODEL_SEQUENCE) {
          if (candidate === currentModel) continue;
          const cd = modelCooldownUntil.get(candidate) || 0;
          if (cd - Date.now() > 3600 * 1000) continue; // Skip 24h locked models
          if (cd < earliestCd) {
            earliestCd = cd;
            bestCandidate = candidate;
          }
        }
        nextModel = bestCandidate;
      }

      if (nextModel && nextModel !== currentModel) {
        const isHealthy = !modelCooldownUntil.has(nextModel) || modelCooldownUntil.get(nextModel)! <= Date.now();
        const waitMs = isHealthy ? 0 : Math.min(Math.max(retrySeconds * 1000, 2000), 10000);
        console.log(`[Gemini API Router] Switching from ${currentModel} to alternate model: ${nextModel} (waiting ${waitMs}ms)`);
        params.model = nextModel;
        if (waitMs) await wait(waitMs, undefined, { signal });
        continue;
      }

      let delay = initialDelay * Math.pow(1.4, attempt - 1) * (1 + Math.random() * 0.3);
      if (delay > 6000) delay = 6000;
      if (delay < 1000) delay = 1000;

      console.log(`[Gemini API Status] Transient error on ${currentModel} (attempt ${attempt}/${maxAttempts}). Retrying in ${Math.round(delay)}ms...`);
      await wait(delay, undefined, { signal });
      continue;
    }
  }
}

const SUBTITLE_TIMELINE = /^[ \t\uFEFF]*(?:\d{1,3}:)?\d{2}:\d{2}(?:[.,]\d{1,3})?[ \t]*-->[ \t]*(?:\d{1,3}:)?\d{2}:\d{2}(?:[.,]\d{1,3})?(?=[ \t\r\n]|$)/m;

function readSubtitle(text: string) {
  const parts = text.split(/(\r\n|\n|\r)/);
  const translatableLines: { index: number; text: string }[] = [];
  let inCue = false;
  let inMetadata = false;

  for (let index = 0; index < parts.length; index += 2) {
    const line = parts[index];
    const trimmed = line.trim();
    if (!trimmed) {
      inCue = false;
      inMetadata = false;
    } else if (!inCue && /^(?:NOTE(?:\s|$)|STYLE$|REGION$)/.test(trimmed)) {
      inMetadata = true;
    } else if (!inMetadata && SUBTITLE_TIMELINE.test(line)) {
      inCue = true;
    } else if (inCue) {
      // Also support SRT files that omit a blank line before the next numbered cue.
      if (/^\d+$/.test(trimmed) && SUBTITLE_TIMELINE.test(parts[index + 2] || "")) continue;
      translatableLines.push({ index, text: line });
    }
  }

  return { parts, translatableLines };
}

function splitLongTranslation(text: string) {
  const limit = 10_000;
  const chunks: { text: string; separator: string }[] = [];
  let start = 0;

  while (text.length - start > limit) {
    const segment = text.slice(start, start + limit);
    let end = segment.lastIndexOf("\n") + 1;
    if (end < limit / 2) {
      const sentenceEnd = /[。！？!?；;][”’」』）)]*[^。！？!?；;]*$/u.exec(segment);
      end = sentenceEnd && sentenceEnd.index >= limit / 2
        ? sentenceEnd.index + /^[。！？!?；;][”’」』）)]*/u.exec(sentenceEnd[0])![0].length
        : limit;
    }
    // Avoid splitting a supplementary Unicode character across requests.
    const nextCodeUnit = text.charCodeAt(start + end);
    if (nextCodeUnit >= 0xdc00 && nextCodeUnit <= 0xdfff) end--;

    const part = text.slice(start, start + end);
    start += end;
    const chunkText = part.trimEnd();
    const trailing = part.slice(chunkText.length);
    const leading = /^\s*/.exec(text.slice(start))![0];
    chunks.push({ text: chunkText, separator: trailing + leading || " " });
    start += leading.length;
  }

  if (start < text.length) chunks.push({ text: text.slice(start), separator: "" });
  return chunks.filter((chunk) => chunk.text.trim());
}

// ═══════════════════════════════════════════════════════════════════════
// Legacy trend entries; duplicate IDs are resolved by the canonical trend warehouse below.
// ═══════════════════════════════════════════════════════════════════════
let trendDictionary: TrendItem[] = [
  {
    id: "sit-rit",
    term: "Sít rịt / Bốc trúng sít rịt",
    vietnameseMeaning: "Việt hóa từ tiếng Anh 'secret' — chỉ những tình huống bất ngờ, cực kỳ hiếm gặp, khó tin xảy đến: có thể là may mắn trúng mánh ngoài mong đợi lẫn xui rủi đến khó tin. Ban đầu xuất phát từ trào lưu mở blind box.",
    englishMeaning: "An extremely rare, unexpected, or surprising event — like pulling a 'secret' rare item in a blind box — could be a lucky jackpot or an absurdly unfortunate twist of fate.",
    origin: "Bắt nguồn từ trend chơi blind box (hộp mù) viral trên TikTok đầu 2025, trong đó 'sít rịt' là tên gọi phiên bản hiếm. Sau đó giới trẻ mở rộng nghĩa để chỉ mọi tình huống bất ngờ hiếm có trong đời thực.",
    exampleProfessional: "Chúng tôi vừa đối mặt với một tình huống phát sinh hết sức bất ngờ và hiếm gặp mà trước đây chưa từng có tiền lệ. (We have just encountered an extremely rare and unprecedented situation.)",
    exampleGenz: "Đang yên đang lành crush tự nhắn trước, đúng là bốc trúng sít rịt luôn — về kể không ai tin!",
    translationToEnglish: "My crush texted me first out of nowhere — I literally pulled a secret rare drop in real life. Nobody's gonna believe this!"
  },
  {
    id: "ve-ke-khong-ai-tin",
    term: "Về kể không ai tin",
    vietnameseMeaning: "Cụm từ mô tả những sự việc quá bất ngờ, kỳ lạ, tréo ngoe hoặc khó tin đến mức chính người trong cuộc cũng không thể tin được — tương tự 'chuyện này nghe như bịa'. Tóm gọn cảm xúc sốc và ngỡ ngàng cực mạnh chỉ bằng một câu ngắn.",
    englishMeaning: "Used to describe an unbelievable, surreal, or outrageous event that sounds made-up but actually happened. Similar to 'nobody would believe this if I told them'.",
    origin: "Viral mạnh trên mạng xã hội từ quý 3/2025 khi giới trẻ dùng câu này để bình luận về những sự kiện đời thực hoặc drama mạng xã hội quá phi thường.",
    exampleProfessional: "Sự kiện vừa xảy ra vượt ra ngoài mọi kịch bản dự đoán và khó có thể hình dung trong thực tế. (The incident that just occurred surpassed all predicted scenarios and is hard to imagine in reality.)",
    exampleGenz: "Xe đang chạy thì gặp đúng idol ngoài đường, về kể không ai tin luôn ý!",
    translationToEnglish: "My idol was just walking down the street while I was driving past — the kind of thing that happens and nobody believes you when you tell them."
  },
  {
    id: "huong-noi-het-phan-doi",
    term: "Hướng nội hết phần đời còn lại",
    vietnameseMeaning: "Câu nói cường điệu hài hước dùng khi ai đó vừa trải qua một tình huống ê chề, xấu hổ hoặc 'quê xệ' đến mức muốn biến mất khỏi xã hội mãi mãi. Không phải tuyên bố thay đổi tính cách thật sự mà là cách thể hiện cảm giác muốn 'độn thổ' tạm thời.",
    englishMeaning: "A dramatic, humorous declaration of wanting to permanently disappear from society after an embarrassing or cringe-worthy moment — 'I'm going fully introvert for the rest of my life.'",
    origin: "Viral từ quý 3/2025 qua các video reaction 'quê độ' trên TikTok, nơi giới trẻ dùng để tóm gọn nỗi xấu hổ đỉnh cao bằng một câu cực hài.",
    exampleProfessional: "Tôi cảm thấy vô cùng ngại ngùng và muốn tránh tiếp xúc với mọi người sau sự cố đó. (I feel extremely embarrassed and wish to avoid social interaction following that incident.)",
    exampleGenz: "Lỡ gọi cô giáo là 'mẹ' trước cả lớp, hướng nội hết phần đời còn lại thôi.",
    translationToEnglish: "Accidentally called the teacher 'mom' in front of the whole class. Going fully offline and introvert for the rest of my life."
  },
  {
    id: "can-phuoc",
    term: "Cạn phước / Hết phước",
    vietnameseMeaning: "Câu cảm thán hài hước ý chỉ ai đó đang hết vận may, liên tục gặp xui xẻo hoặc rơi vào tình huống trớ trêu không lối thoát. Bắt nguồn từ quan niệm tâm linh 'phước đức' của người Việt nhưng được Gen Z biến tấu thành câu đùa cửa miệng.",
    englishMeaning: "Running out of luck or blessings — used humorously when bad luck keeps piling up or fate is clearly not on someone's side.",
    origin: "Kết hợp triết lý dân gian 'phước đức' truyền thống với văn hóa meme mạng xã hội 2025, nhanh chóng viral trên Threads và TikTok Việt Nam.",
    exampleProfessional: "Dường như vận may chưa đồng hành cùng chúng ta trong giai đoạn này. (It seems fortune has not been on our side during this period.)",
    exampleGenz: "Sáng trễ xe, trưa quên ví, chiều mưa không mang áo mưa — cạn phước rồi bà ơi!",
    translationToEnglish: "Late for the bus in the morning, forgot my wallet at lunch, got caught in the rain without a raincoat in the afternoon — I've officially run out of luck, bestie!"
  },
  {
    id: "nhin-dien-anh",
    term: "Nhìn điện ảnh",
    vietnameseMeaning: "Lời khen ngợi cao cấp dành cho một hình ảnh, khoảnh khắc, hoặc bức ảnh đẹp đến mức giống như một cảnh quay trong phim điện ảnh — có chiều sâu, thẩm mỹ và cảm xúc vượt trội so với ảnh chụp thông thường.",
    englishMeaning: "Cinematic — describing a photo, scene, or moment so visually stunning it looks like a movie still. High-praise compliment for aesthetics.",
    origin: "Phát triển từ văn hóa chụp ảnh nghệ thuật và review phim trên mạng xã hội Việt Nam 2025, khi giới trẻ dùng tiêu chí 'điện ảnh' như thước đo cao nhất của vẻ đẹp thị giác.",
    exampleProfessional: "Chất lượng hình ảnh truyền thông của sự kiện lần này đạt chuẩn thẩm mỹ chuyên nghiệp ở mức rất cao. (The media imagery quality of this event meets a very high professional aesthetic standard.)",
    exampleGenz: "Ảnh anh ấy chụp ở Hội An lúc hoàng hôn nhìn điện ảnh quá, tưởng poster phim luôn!",
    translationToEnglish: "His golden-hour photo in Hội An looks so cinematic, I thought it was a movie poster!"
  },
  {
    id: "mai-keo",
    term: "Mãi keo",
    vietnameseMeaning: "Chỉ mối quan hệ gắn bó khăng khít, bền chặt không thể tách rời — như keo dính liền hai vật thể. Dùng để ca ngợi tình bạn thân, tình yêu hoặc đồng đội cực kỳ ăn ý và trung thành.",
    englishMeaning: "Inseparably close, glued-together tight — describing a bond that's unbreakable, like best friends or a couple that's always together.",
    origin: "Biến tấu thú vị của thành ngữ 'keo sơn gắn bó' trong tiếng Việt, được Gen Z rút gọn và đảo trật tự thành 'mãi keo' để nghe ngắn gọn, vui tai và viral hơn trên Threads/TikTok.",
    exampleProfessional: "Mối quan hệ hợp tác giữa hai đơn vị đã trở nên vô cùng bền vững và không thể tách rời. (The collaborative relationship between the two units has become extremely solid and inseparable.)",
    exampleGenz: "Tụi mình quen nhau từ lớp 6, giờ đi làm cùng chỗ luôn — đúng là mãi keo không rời!",
    translationToEnglish: "We've known each other since 6th grade, now we even work at the same place — glued at the hip forever, no cap!"
  },
  {
    id: "fen-oi",
    term: "Fen ơi / Các fen",
    vietnameseMeaning: "Từ gọi thân mật dành cho bạn bè, cộng đồng hoặc người theo dõi trên mạng xã hội — Việt hóa từ 'friend/fan'. 'Các fen' tương đương 'các bạn ơi' nhưng mềm mại, gần gũi và mang sắc thái cộng đồng ấm áp hơn.",
    englishMeaning: "A warm, casual way to address friends, followers, or the community online — a Vietnamized blend of 'friend' and 'fan'. Used like 'hey guys' or 'y'all'.",
    origin: "Phổ biến rộng rãi qua phong cách nói chuyện của các TikToker, YouTuber và Threads creator Việt Nam từ 2024-2025, đặc biệt viral qua TikToker Tuấn Dương với câu mở đầu 'Các mom ơi!' biến tấu thành 'Fen ơi!'.",
    exampleProfessional: "Kính gửi toàn thể cộng đồng và những người đã đồng hành cùng chúng tôi trong thời gian qua. (Dear entire community and those who have accompanied us during this time.)",
    exampleGenz: "Fen ơi fen ơi, hôm nay mình vừa có tin cực hot muốn chia sẻ với tụi mình!",
    translationToEnglish: "Hey y'all, hey y'all — I've got some super hot news to share with you all today!"
  },
  {
    id: "gato",
    term: "Gato / Gato thôi đừng lo",
    vietnameseMeaning: "Trạng thái ghen tị, tức tối hoặc đố kỵ ngầm khi thấy người khác có thứ mình muốn (ảnh đẹp, người yêu xịn, chuyến du lịch sang...). 'Gato' là viết tắt hài hước của 'Ghen Ăn Tức Ở'. Câu đủ bộ là 'gato thôi đừng lo' — tức thừa nhận mình ghen một cách hài hước tự trào.",
    englishMeaning: "Jealous, envious — a punny abbreviation in Vietnamese. 'Gato' is shorthand for being full-on jealous of someone's good life, looks, or relationship. Used humorously as a self-aware admission of envy.",
    origin: "Viết tắt của cụm 'Ghen Ăn Tức Ở' — thành ngữ Việt cổ chỉ sự ghen tị — được Gen Z rút gọn thành 'GATO' (đọc là 'ga-tô' giống bánh gateau), viral mạnh trên Facebook, Instagram và Threads 2024-2026.",
    exampleProfessional: "Chúng tôi thừa nhận rằng sự cạnh tranh của đối thủ đã tạo ra một áp lực và khích lệ đáng kể cho đội ngũ. (We acknowledge that the competitor's performance created considerable pressure and motivation for our team.)",
    exampleGenz: "Nhìn ảnh du lịch Maldives của nhỏ bạn xong thì gato thôi đừng lo — giàu vãi luôn!",
    translationToEnglish: "Saw my friend's Maldives vacation photos and I am fully jealous — like, being rich looks so good on her, I can't even."
  },
  {
    id: "tinh-hoa-hoi-tu",
    term: "Tinh hoa hội tụ",
    vietnameseMeaning: "Câu khen cực đỉnh dành cho khoảnh khắc khi nhiều thứ xuất sắc, ưu việt hoặc đỉnh cao đồng loạt xuất hiện ở một nơi — như một buổi tụ hợp toàn người tài, một sự kiện có toàn ngôi sao, hoặc một bộ đồ phối chuẩn từng chi tiết.",
    englishMeaning: "A confluence of excellence — when all the best elements come together in one place, person, or moment. Like a dream team assembled or peak aesthetics achieved.",
    origin: "Câu nói ban đầu mang tính học thuật trang trọng, bị Gen Z Việt 'chiếm dụng' và biến thành meme khen ngợi cực phẩm cho mọi thứ từ combo đồ ăn ngon đến squad toàn crush, viral đặc biệt mạnh năm 2025.",
    exampleProfessional: "Buổi hội thảo quy tụ đầy đủ các chuyên gia hàng đầu trong lĩnh vực, tạo nên một sự kiện tri thức vô cùng đặc sắc. (The seminar gathered all the leading experts in the field, creating an exceptionally remarkable intellectual event.)",
    exampleGenz: "Bàn tiệc hôm nay có lẩu Thái, sushi, chè ba màu và bubble tea — tinh hoa hội tụ cả rồi còn gì!",
    translationToEnglish: "Tonight's table has Thai hotpot, sushi, three-color dessert soup AND bubble tea — a true convergence of excellence, nothing else to say!"
  },
  {
    id: "bat-day-vo-tay",
    term: "Đang ngủ mà phải bật dậy vỗ tay 20p",
    vietnameseMeaning: "Câu khen siêu cường độ — ý chỉ điều gì đó hay, hài hoặc xuất sắc đến mức dù đang ngủ say cũng phải choàng tỉnh dậy để vỗ tay tán thưởng 20 phút. Mức khen cao hơn cả 'đỉnh nóc kịch trần'.",
    englishMeaning: "Ultimate hyperbolic praise — something so funny or impressive it would literally wake you from sleep just to give a standing ovation. Higher praise than 'amazing'.",
    origin: "Cụm từ cường điệu hài hước viral trên TikTok và Threads Việt Nam, được trang @genzedition phổ biến rộng rãi trong cộng đồng Gen Z.",
    exampleProfessional: "Màn trình diễn của đội nhóm tối qua thực sự xuất sắc đến mức vượt ngoài mọi kỳ vọng. (Last night's team performance was truly outstanding, exceeding all expectations.)",
    exampleGenz: "Câu chốt hạ của anh ấy trong buổi thuyết trình đỉnh đến mức đang ngủ mà phải bật dậy vỗ tay 20p luôn!",
    translationToEnglish: "His closing line in the presentation was so fire I would've woken up from a dead sleep just to clap for 20 minutes straight."
  },
  {
    id: "hai-huoc-tuong-minh-vo-duyen",
    term: "Hài hước tưởng mình vô duyên",
    vietnameseMeaning: "Câu khen dí dỏm dành cho ai đó hài hước đến mức ranh giới mỏng manh giữa 'duyên dáng cực kỳ' và 'vô duyên không đỡ được' — tức là hài đến độ bản thân cũng không biết mình đang duyên hay vô duyên nữa. Thay thế câu phản ứng cũ 'sao mà hài vậy trời'.",
    englishMeaning: "So funny you blur the line between charming and cringe — humorously unaware of how chaotic your own comedy is. A more self-aware compliment replacing the blunt 'why are you so funny'.",
    origin: "Trend so sánh cách nói cũ vs mới của @genzedition trên mạng xã hội, khuyến khích dùng câu phản hồi sắc sảo hơn thay vì câu cảm thán thô.",
    exampleProfessional: "Phong cách hài hước của anh ấy rất độc đáo và khó đoán, tạo ra sự thú vị bất ngờ trong mọi cuộc trò chuyện. (His comedic style is very unique and unpredictable, creating unexpected delight in every conversation.)",
    exampleGenz: "Ông bạn kể chuyện xong cả bàn im lặng 3 giây rồi phá cười — hài hước tưởng mình vô duyên luôn ấy!",
    translationToEnglish: "He finished telling the story, the whole table went silent for 3 seconds then burst out laughing — so chaotically funny he had no idea if he was charming or just a menace."
  },
  {
    id: "the-ma-lai-hay",
    term: "Thế mà lại hay",
    vietnameseMeaning: "Câu thừa nhận ngạc nhiên thú vị khi thứ tưởng dở, tưởng kỳ lạ hoặc tưởng thất bại lại hóa ra hay không ngờ. Thay thế câu phản ứng cũ 'hay á, được á' vốn nghe thụ động và thiếu chân thành. Nghe tự nhiên, tinh tế và chân thật hơn nhiều.",
    englishMeaning: "An authentic surprised acknowledgment — 'that actually works / turned out better than expected'. Replaces the passive 'not bad, ok I guess' with genuine impressed surprise.",
    origin: "Xu hướng nâng cấp phản ứng cảm xúc trong giao tiếp Gen Z, được trang @genzedition hướng dẫn dùng câu này thay vì câu thụ động 'hay á, được á' nghe thiếu nhiệt tình.",
    exampleProfessional: "Giải pháp không theo quy chuẩn thông thường này hóa ra lại mang lại hiệu quả đáng ngạc nhiên. (This unconventional solution turned out to produce surprisingly effective results.)",
    exampleGenz: "Tưởng kết hợp màu xanh lá với màu đỏ sẽ xấu kinh khủng, mà mặc lên thế mà lại hay thật!",
    translationToEnglish: "Thought mixing green and red would look absolutely terrible, but wearing it together? That actually slaps unexpectedly."
  },
  {
    id: "ban-ay-da-noi-thi-ok-di",
    term: "Bạn ấy đã nói như vậy thì ok đi",
    vietnameseMeaning: "Câu phản hồi điềm tĩnh, chín chắn khi ai đó kể chuyện về một người nói điều gì đó tệ hoặc gây tức giận — thay vì leo thang xung đột bằng câu 'm đừng có xàm nữa', câu này thể hiện sự bình thản cao thượng và kín đáo. Ngụ ý 'ok, người đó đã bộc lộ bản thân rồi, mình cứ bình thản tiến về phía trước'.",
    englishMeaning: "A calm, dignified response to someone saying something offensive or hurtful — instead of escalating, this phrase signals composed detachment: 'noted, that says more about them than me, moving on'.",
    origin: "Trend nâng cấp phản ứng khi nghe drama hoặc lời nói tệ, được @genzedition hướng dẫn thay thế câu leo thang cũ bằng câu bình thản cao thượng hơn.",
    exampleProfessional: "Trong bối cảnh đó, cách phản hồi bình tĩnh và không đối đầu sẽ thể hiện sự chuyên nghiệp cao hơn. (In that context, a calm and non-confrontational response would demonstrate higher professionalism.)",
    exampleGenz: "Nó nói mày không đủ giỏi để làm việc đó á? Bạn ấy đã nói như vậy thì ok đi — kệ, mày cứ làm đỉnh lên cho nó xem.",
    translationToEnglish: "They said you're not good enough for that? They've said what they said — noted, now go prove them wrong by being absolutely excellent."
  },
  {
    id: "di-lam-cong-ty-khong-t-xin-cho",
    term: "Đi làm công ty không t xin cho",
    vietnameseMeaning: "Câu đáp trả cực hài và tự tin trước kẻ hay châm chọc 'mày rảnh lắm hả' — ngụ ý 'nếu mày muốn bận rộn thì tao sẵn sàng giới thiệu việc làm cho, đừng có lo chuyện của tao'. Vừa dí dỏm vừa ngầu, không cần lên giọng mà vẫn cắt đứt được câu hỏi thiếu tế nhị.",
    englishMeaning: "A witty clap-back to 'do you have nothing better to do?' — implying 'if you want me busy, I can literally get you a job referral'. Calm, confident, and perfectly sharp.",
    origin: "Trend nâng cấp câu đáp trả khi bị hỏi 'mày rảnh lắm hả', được @genzedition phổ biến như cách phản hồi thông minh thay vì bực bội.",
    exampleProfessional: "Nếu bạn quan tâm đến việc tăng năng suất, tôi rất sẵn lòng chia sẻ some cơ hội nghề nghiệp phù hợp. (If you're interested in increasing productivity, I'd be happy to share some relevant career opportunities.)",
    exampleGenz: "Mày lại hỏi t rảnh hả? Đi làm công ty không t xin cho, chỗ t đang thiếu người lắm đó!",
    translationToEnglish: "You're asking if I have nothing better to do? I can literally get you a job referral — we're hiring, interested?"
  },
  {
    id: "t-dien-lam-roi-day",
    term: "T điên lắm rồi đấy",
    vietnameseMeaning: "Câu cảnh báo nhẹ nhàng nhưng đầy hàm ý 'đừng đùa quá trớn' — thay thế câu 'làm giống ôn gì dạ' vốn nghe thụ động và không rõ thái độ. Câu này thể hiện rõ giới hạn kiên nhẫn đã gần đến ngưỡng, nhưng theo tone điềm tĩnh và hài hước, không phải đang thực sự tức giận.",
    englishMeaning: "A calm but pointed warning — 'I'm reaching my limit, don't push it'. Replaces vague passive-aggressive deflection with clear, cool boundary-setting. Not truly angry, just calmly done.",
    origin: "Trend thay thế câu phản ứng mơ hồ bằng câu tuyên bố giới hạn rõ ràng hơn, được @genzedition hướng dẫn như cách giao tiếp thẳng thắn mà vẫn dí dỏm.",
    exampleProfessional: "Tôi cần thông báo rằng tình huống này đã vượt quá ngưỡng chịu đựng hợp lý và cần được giải quyết ngay. (I need to inform you that this situation has exceeded a reasonable threshold and requires immediate resolution.)",
    exampleGenz: "Nó cứ nhờ t làm giúp mãi mà không nói cảm ơn lần nào — t điên lắm rồi đấy nha, lần sau nhớ đấy.",
    translationToEnglish: "She keeps asking me for favors but never once says thank you — I'm genuinely at my limit here, just a heads-up for next time."
  },
  {
    id: "gianh-chua-voi-phat",
    term: "Giành chùa với Phật",
    vietnameseMeaning: "Câu ví von hài hước và sắc bén chỉ hành động cố tình cạnh tranh hoặc lấn át ở nơi/lĩnh vực mà người khác rõ ràng chiếm ưu thế tuyệt đối — tức là 'hiền dữ còn hơn Phật thì ai dám so'. Thay thế câu 'sao má này hiền dữ vậy trời' bằng một câu so sánh có chiều sâu văn hóa và hài hước hơn nhiều.",
    englishMeaning: "Fighting the Buddha for ownership of the temple — meaning someone is so incredibly patient, kind, or dominant in their domain that competing with them is absurd. Used to compliment extreme composure or capability.",
    origin: "Thành ngữ dân gian Việt Nam 'giành chùa với Phật' được Gen Z tái sử dụng sáng tạo để khen ngợi người có tính kiên nhẫn, hiền lành hoặc năng lực vượt trội đến mức không ai dám tranh, được @genzedition phổ biến.",
    exampleProfessional: "Mức độ kiên nhẫn và bình tĩnh của anh ấy trong các tình huống áp lực cao thực sự vượt trội so với mặt bằng chung. (His level of patience and composure under high-pressure situations is truly exceptional.)",
    exampleGenz: "Sếp mình bị khách hàng la hét cả tiếng mà vẫn mỉm cười nhẹ nhàng — đúng là giành chùa với Phật luôn!",
    translationToEnglish: "My boss got screamed at by a client for a whole hour and just smiled calmly the entire time — you'd literally be fighting the Buddha for that level of peace."
  },
  {
    id: "dinh-noc",
    term: "Đỉnh nóc kịch trần bay phấp phới",
    vietnameseMeaning: "Trạng thái đạt đến đỉnh cao tuyệt đối, cực kỳ xuất sắc, hoàn hảo và thăng hoa tột độ (bắt nguồn từ chương trình Anh Trai Say Hi).",
    englishMeaning: "To reach the absolute peak, legendary success, over the top, or hitting the absolute ceiling of excellence.",
    origin: "Bùng nổ từ phát ngôn hài hước của nam ca sĩ trong chương trình thực tế âm nhạc 'Anh Trai Say Hi' năm 2024 và làm mưa làm gió mạng xã hội suốt 2025-2026.",
    exampleProfessional: "Sự kiện ra mắt sản phẩm mới của tập đoàn đã gặt hái thành công vượt bậc ngoài mong đợi. (The corporation's new product launch event has achieved extraordinary success beyond expectation.)",
    exampleGenz: "Quả visual hôm nay của anh ấy đúng là đỉnh nóc kịch trần bay phấp phới luôn!",
    translationToEnglish: "His visual look today is absolutely insane, hitting the absolute peak of perfection!"
  },
  {
    id: "over-hop",
    term: "Over hợp",
    vietnameseMeaning: "Sự hòa hợp, ăn khớp hoặc phù hợp đến mức hoàn hảo giữa hai người, hai sự vật hoặc một phong cách phối đồ nào đó (kết hợp tiếng Anh 'Over' và tiếng Việt 'Hợp').",
    englishMeaning: "A perfect match, incredibly compatible, or matching flawlessly.",
    origin: "Lóng kép tiếng Anh-Việt bùng nổ mạnh mẽ trên các cộng đồng Threads và TikTok Việt Nam khi nói về tình hữu nghị hoặc gu thời trang.",
    exampleProfessional: "Hai phòng ban phối hợp cực kỳ ăn ý trong chiến dịch quảng bá này. (The two departments cooperated in perfect synergy during this promotional campaign.)",
    exampleGenz: "Tóc mới với màu son này trông over hợp với bà luôn á!",
    translationToEnglish: "Your new haircut and this lipstick shade are a perfect match for you!"
  },
  {
    id: "bao-thu",
    term: "Báo / Báo thủ",
    vietnameseMeaning: "Chỉ người hoặc động vật chuyên gây ra rắc rối oái oăm, làm hỏng việc, tốn tiền khôi phục hoặc tạo thêm gánh nặng phi lý cho tập thể.",
    englishMeaning: "A troublemaker, dynamic spoiler, or double-trouble person who consistently messes up tasks or causes headaches.",
    origin: "Xuất phát từ cụm từ quen thuộc 'báo đời báo hại' và bùng nổ thành xu hướng hài hước trên các video clip về thú cưng nghịch phá.",
    exampleProfessional: "Người nhân viên này thường xuyên mắc lỗi nghiêm trọng gây tổn hại đến tiến độ chung. (This employee frequently makes critical errors that disrupt the overall progress.)",
    exampleGenz: "Đã dặn ở nhà ngoan rồi mà con báo này lại gặm nát đôi dép tổ ong của tôi.",
    translationToEnglish: "I told this troublemaker to behave at home, but he chewed up my slipper again."
  },
  {
    id: "lat-ma",
    term: "Hệ Lạt Ma / Sống lowkey",
    vietnameseMeaning: "Lối sống ẩn mình, kín tiếng (lowkey), ít chia sẻ trạng thái đời tư, giữ tinh thần cân bằng, thanh tịnh tránh mọi thị phi sóng gió mạng.",
    englishMeaning: "Living extremely lowkey, private design, keeping a low profile, and staying away from online drama.",
    origin: "Chơi chữ dí dỏm giữa 'Lạt ma' thanh tịnh và phong cách sống 'low-key' của bộ phận giới trẻ văn phòng dạo gần đây.",
    exampleProfessional: "Anh ấy sống rất khép kín và không thích tham gia vào các hoạt động tập thể ồn ào. (He is very private and dislikes participating in noisy social gatherings.)",
    exampleGenz: "Bật chế độ sống lạt ma thôi, dạo này xô bồ mệt mỏi quá chừng.",
    translationToEnglish: "Switching to lowkey mode, life is just too chaotic and tiring lately."
  },
  {
    id: "trom-via",
    term: "Trộm vía / Trộm vía sương sương",
    vietnameseMeaning: "Khẩu ngữ may mắn cầu mong sự che chở của bề trên tránh xui rủi hay jinx khi khen ngợi sức khỏe, tiền tài hoặc sự suôn sẻ của một sự việc.",
    englishMeaning: "Touch wood / knock on wood, or expressing gratitude for good luck/health without jinxing it.",
    origin: "Một quan niệm tâm linh dân gian Việt Nam lâu đời, được Gen Z biến tấu dùng đính kèm như một kiểu đệm hài hước khi chia sẻ tin vui.",
    exampleProfessional: "May mắn thay, công việc kinh doanh của chúng tôi vẫn duy trì lợi nhuận ổn định. (Fortunately, our business operations still maintain a stable profit.)",
    exampleGenz: "Trộm vía tháng này KPI đạt kịch trần không bị sếp dí.",
    translationToEnglish: "Touch wood, I hit my KPI target perfectly this month without getting scolded by my boss."
  },
  {
    id: "check-var",
    term: "Check var",
    vietnameseMeaning: "Kiểm tra, xác minh thông tin, đối chiếu bằng chứng (xuất phát từ VAR bóng đá). Thường dùng khi muốn kiểm tra tính đúng đắn của lời nói, sao kê, hoặc gia thế của ai đó.",
    englishMeaning: "To cross-examine, audit, fact-check, or verify someone's claims or background (originally from football's Video Assistant Referee).",
    origin: "Xuất phát từ công nghệ VAR trong bóng đá và bùng nổ mạng xã hội sau các sự kiện kiểm tra sao kê từ thiện hoặc đối chiếu các phát ngôn tự đắc.",
    exampleProfessional: "Chúng ta cần kiểm chứng lại số liệu báo cáo này trước cuộc họp. (We need to verify these report figures before the meeting.)",
    exampleGenz: "Đợi tí để qua check var thanh niên này xem có bốc phét không đã.",
    translationToEnglish: "Let me check their facts/background to see if they're bragging or lying."
  },
  {
    id: "flex",
    term: "Flex / Flexing",
    vietnameseMeaning: "Khoe khoang thành tích, tài sản, bằng cấp... nhưng theo hướng dí dỏm, tinh tế hoặc đôi khi là thẳng thừng để gây chú ý.",
    englishMeaning: "To show off achievements, qualifications, or wealth, typically in a subtle, humblebrag, or outright boastful way.",
    origin: "Từ lóng tiếng Anh được đón nhận và bùng nổ cực mạnh tại Việt Nam thông qua các trào lưu hội nhóm 'Flex đến hơi thở cuối cùng'.",
    exampleProfessional: "Anh ấy vừa đạt danh hiệu học sinh xuất sắc toàn trường. (He has just achieved the title of valedictorian of the school.)",
    exampleGenz: "Nghĩ mãi không ra caption gì nên đăng tạm quả bằng Thạc sĩ Harvard này lên flex nhẹ cái.",
    translationToEnglish: "Couldn't think of a caption, so just posting my Harvard Master's degree to humblebrag a little."
  },
  {
    id: "xit-keo",
    term: "Xịt keo / Xịt keo cứng ngắc",
    vietnameseMeaning: "Bị sững sờ, đứng hình, á khẩu không biết nói gì trước một tình huống bất ngờ hoặc câu phát biểu dở khóc dở cười.",
    englishMeaning: "To be completely stunned, speechless, frozen, dumbfounded, or caught off-guard.",
    origin: "Bắt nguồn từ biểu cảm đứng hình của một á hậu trong chương trình truyền hình thực tế khi nghe câu hỏi hỏi xoáy đáp xoay.",
    exampleProfessional: "Lời phát biểu của đối tác làm chúng tôi vô cùng bất ngờ và chưa kịp phản ứng. (The partner's statement made us extremely surprised and we haven't reacted yet.)",
    exampleGenz: "Nghe xong câu hỏi của sếp mà cả phòng xịt keo cứng ngắc luôn.",
    translationToEnglish: "We were all completely speechless/dumbfounded by the boss's question."
  },
  {
    id: "kiep-nan-82",
    term: "Kiếp nạn thứ 82",
    vietnameseMeaning: "Một tai nạn, tình huống oái oăm, xui xẻo hoặc thử thách cực kỳ phiền phức xuất hiện thêm trong cuộc sống.",
    englishMeaning: "An extra annoying hurdle, bad luck, or ridiculous obstacle in life (referencing the 81 tribulations of Sun Wukong in Journey to the West).",
    origin: "Lấy cảm hứng từ 81 kiếp nạn của thầy trò Đường Tăng phim Tây Du Ký, ví von những trớ trêu hằng ngày là kiếp nạn tiếp theo.",
    exampleProfessional: "Dự án lại gặp phải một sự cố phát sinh ngoài ý muốn. (The project encountered another unexpected glitch.)",
    exampleGenz: "Sáng ra đi làm thì hỏng xe, đúng là gặp cái kiếp nạn thứ 82.",
    translationToEnglish: "My car broke down on my way to work this morning, talk about having bad luck on top of bad luck."
  },
  {
    id: "cuu-du-chua",
    term: "Cứu dữ chưa / Ét ô ét",
    vietnameseMeaning: "Tiếng kêu cứu hài hước trước những tình huống trớ trêu, dở khóc dở cười hoặc không đỡ nổi.",
    englishMeaning: "A humorous cry for help (translates literally to 'Have you rescued me yet?' or 'SOS') when facing awkward or overwhelming events.",
    origin: "Phát ngôn của một nhà sáng tạo nội dung trong clip ngắn khi gặp sự cố, nhanh chóng viral toàn cõi mạng.",
    exampleProfessional: "Tình huống hiện tại đang rất cấp bách, rất mong nhận được sự hỗ trợ. (The current situation is very urgent, we highly appreciate your support.)",
    exampleGenz: "Ngồi làm OT tới 12h đêm mà task vẫn ngập đầu, cứu dữ chưa!",
    translationToEnglish: "Doing overtime till midnight and still buried in tasks. Send help!"
  },
  {
    id: "rizz",
    term: "Rizz (Mỹ 🇺🇸)",
    vietnameseMeaning: "Khả năng thu hút, quyến rũ hoặc tán tỉnh người khác bằng lời nói, sự tự tin và phong cách lôi cuốn (viết tắt của 'charisma').",
    englishMeaning: "The ability to attract or charm someone through wordplay, supreme confidence, and stylish allure.",
    origin: "Phổ biến rộng rãi bởi streamer người Mỹ Kai Cenat vào năm 2021 và nhanh chóng được chọn là Từ của năm bởi từ điển Oxford vào năm 2023.",
    exampleProfessional: "Anh ấy có một sức hút cá nhân vô cùng lớn và dễ dàng thuyết phục khách hàng. (He has immense personal charisma and easily persuades clients.)",
    exampleGenz: "Thằng bạn tôi có quả rizz vô cực, thả thính phát nào dính phát nấy luôn.",
    translationToEnglish: "My friend has unlimited rizz, every pickup line of his lands perfectly."
  },
  {
    id: "no-cap",
    term: "No Cap (Mỹ 🇺🇸)",
    vietnameseMeaning: "Nói thật, nói thẳng, không hề lừa lọc hay phóng đại (còn 'cap' đơn lẻ nghĩa là nói dối). Tương đương với 'thật 100%' hoặc 'thề danh dự'.",
    englishMeaning: "Meaning 'no lie', 'for real', or 'seriously'. Highly popular in Atlanta Hip Hop culture before spreading globally on TikTok.",
    origin: "Bắt nguồn từ tiếng lóng Hip-hop tại Atlanta vào khoảng năm 2010 khi 'cap' có nghĩa là khoác lác hoặc nói dối.",
    exampleProfessional: "Tôi hoàn toàn nghiêm túc và cam kết về chất lượng của sản phẩm này. (I am completely serious and committed to the quality of this product.)",
    exampleGenz: "Trận đấu hôm nay hay dã man con ngan luôn, no cap!",
    translationToEnglish: "The game today was absolutely insane, no cap!"
  },
  {
    id: "chi-gua",
    term: "吃瓜 (Ăn Dưa / Hóng Biến - Trung 🇨🇳)",
    vietnameseMeaning: "Ngồi hóng hớt tin đồn drama, sự việc tranh cãi từ người khác một cách hứng thú mà không tự mình can thiệp hay liên quan.",
    englishMeaning: "Being a bystander gossiping or amusedly watching public drama / scandals unfold without being personally involved.",
    origin: "Xuất phát từ từ lóng '吃瓜群众' (quần chúng ăn dưa hấu) trên các diễn đàn mạng Trung Quốc như Weibo khi miêu tả nhóm người hiếu kỳ.",
    exampleProfessional: "Dư luận xã hội đang cực kỳ quan tâm đến vụ tranh chấp thương mại công khai này. (The public is highly closely monitoring this public trade dispute.)",
    exampleGenz: "Sáng ra lướt Facebook thấy drama công ty nọ bay lơ lửng, thế là làm ngay một đĩa dưa hóng mỏi tay.",
    translationToEnglish: "Woke up and saw office drama floating on Facebook, so I grabbed a bowl of popcorn and started enjoying the show."
  },
  {
    id: "sang-van",
    term: "爽文 (Sảng Văn / Gió Đảo Chiều - Trung 🇨🇳)",
    vietnameseMeaning: "Thể loại nội dung, câu chuyện đưa người đọc trải qua các uất ức ban đầu rồi đột ngột đảo chiều thắng lợi, khiến trái tim vô cùng hả hê, cực kỳ sung sướng.",
    englishMeaning: "Content / storylines designed to deliver pure instant gratification, vindication, and satisfaction through epic turnarounds.",
    origin: "Từ ngành công nghiệp tiểu học mạng Trung Quốc, nơi nhân vật chính bị chèn ép rồi đột ngột thăng cấp, vả mặt tất cả những ai khinh bỉ mình.",
    exampleProfessional: "Kế hoạch lội ngược dòng ngoạn mục này đã giúp doanh nghiệp khôi phục uy tín hoàn toàn. (This spectacular turnaround plan helped the business fully restore its reputation.)",
    exampleGenz: "Vừa bị đối tác hắt hủi xong, ngay chiều hôm sau nhận được hợp đồng x10, đúng là sảng văn đời thực!",
    translationToEnglish: "Just got snubbed by a partner, then secured a 10x contract the next afternoon. Pure sweet vindication!"
  },
  {
    id: "chua-lanh",
    term: "Chữa lành (Healing)",
    vietnameseMeaning: "Trào lưu thực hiện các hoạt động an yên để xoa dịu tâm hồn, xốc lại tinh thần sau các áp lực đời sống. Thường được Gen Z sử dụng châm biếm mỗi khi lười hoặc trốn việc đi chơi.",
    englishMeaning: "Originally psychological healing or self-care, but now humorously used by Gen Z as a sarcastic excuse to shirk work and go on luxury vacations.",
    origin: "Bắt nguồn từ sự chú trọng sức khỏe tinh thần, sau đó bị thương mại hóa và được giới trẻ Việt sử dụng châm biếm mỗi khi muốn đi du lịch xả stress.",
    exampleProfessional: "Chúng ta cần nghỉ ngơi hợp lý để phục hồi năng lượng và cân bằng lại trạng thái tinh thần của bản thân. (We need to rest properly to recover our energy and balance our mental state.)",
    exampleGenz: "Tuần này sếp dí deadline mệt mỏi quá, chắc phải book ngay vé đi Đà Lạt chữa lành tâm hồn thôi.",
    translationToEnglish: "The boss is piling on so many frustrating deadlines this week, I think I need to book a ticket to Da Lat immediately to practice some self-care."
  },
  {
    id: "delulu",
    term: "Delulu (Ảo tưởng)",
    vietnameseMeaning: "Hành động tự tạo niềm tin, hy vọng mãnh liệt (thường mang tính không thực tế, ảo vọng hài hước) vào một viễn cảnh tươi đẹp nào đó. Câu nói kinh điển: 'Delulu chính là chìa khóa mở ra solulu (solution)'.",
    englishMeaning: "Being delightfully delusional, forming hyper-idealistic expectations or fantasy scenarios, often coupled with the humor 'delulu is the solulu (solution)'.",
    origin: "Vốn là thuật ngữ gốc K-pop (delusional) được Threads Việt Nam Việt hóa sâu sắc từ 2024 và bùng nổ đỉnh điểm trong giai đoạn 2025-2026.",
    exampleProfessional: "Chúng ta không nên quá lạc quan phi thực tế khi chưa có số liệu chứng minh rõ ràng. (We should not be unrealistically optimistic without clear supporting data.)",
    exampleGenz: "Tuy crush đã có người yêu nhưng mình vẫn luôn delulu một ngày nào đó hai người họ sẽ chia tay và anh ấy sẽ tìm đến mình.",
    translationToEnglish: "The crush is already in a relationship, but I am still totally delulu that they'll break up and he will run to me."
  },
  {
    id: "yapping",
    term: "Yapping (Yap nhảm / Yap liên tục)",
    vietnameseMeaning: "Hành động lải nhải, nói liến thoắng không ngừng về những câu chuyện vô thưởng vô phạt hoặc đời sống cá nhân trên mạng xã hội mà không thực sự mang lại giá trị hay độ sâu sắc.",
    englishMeaning: "To talk excessively, ramble, or chatter relentlessly about insignificant things, often self-deprecatingly reference by modern content creators.",
    origin: "Từ lóng quốc tế bùng nổ trên Threads và TikTok toàn cầu, nhanh chóng trở thành phong cách viết bài chia sẻ tản mạn của giới văn phòng trẻ Việt Nam.",
    exampleProfessional: "Bài phát biểu kéo dài của người thuyết trình tương đối rườm rà và tản mạn thông tin lạc đề. (The presenter's lengthy speech was somewhat redundant and deviated from the main topic.)",
    exampleGenz: "Mới lên Threads yap nhảm một buổi sáng mà đã thu hút thêm 50 followers mới rồi, vô tri thực sự.",
    translationToEnglish: "Just yapped on Threads for a morning session and somehow gained 50 new followers. Peak silly."
  },
  {
    id: "cuu-toi",
    term: "Cứu / Cứu tôi",
    vietnameseMeaning: "Lời thốt lên ngắn gọn tỏ ý bất lực tuyệt đối, chịu thua hoặc cạn lời trước hành vi dại dột, câu đùa sáo rỗng hoặc hoàn cảnh eo hẹp của người khác (hay bản thân).",
    englishMeaning: "A highly concise, exasperated, and dramatic exclamation of helpless surrender (translates as 'Send help' or 'Save me').",
    origin: "Sự tối giản hóa của hệ tư tưởng 'Chúa cứu thế' và các câu cầu viện cũ, được Gen Z tinh giản thành đúng một từ duy nhất 'Cứu' để tạo tiếng cười bất lực.",
    exampleProfessional: "Tình thế vô cùng nan giải và chúng tôi đang rất khẩn thiết tìm kiếm các phương án giải tỏa hỗ trợ. (We are in a difficult situation and urgently seeking immediate support or interventions.)",
    exampleGenz: "Đứa bạn rủ đi cà phê mà nó mang theo đúng 5 nghìn đồng, cứu!",
    translationToEnglish: "My friend invited me to coffee but showed up with only 5 thousand VND in her pocket. Rescue me, please!"
  },
  {
    id: "vo-tri",
    term: "Vô tri",
    vietnameseMeaning: "Hành động hoặc biểu cảm mang tính ngây ngô, ngớ ngẩn, không chứa đựng ý nghĩ sâu xa hay logic phức tạp nào nhưng vô cùng dễ thương và tạo tiếng cười sảng khoái phi lý.",
    englishMeaning: "Unthinking, nonsensical, or mindless but humorously cute behavior, often associated with a blank smile or doing things for no reason.",
    origin: "Xuất phát từ cụm từ 'vật vô tri vô giác', được giới sáng tạo nội dung Việt biến tấu để tóm gọn tính cách ngơ ngẩn vô hại của người và thú cưng hiện nay.",
    exampleProfessional: "Hành động tự phát không có kế hoạch rõ ràng có thể gây ra một vài hiểu lầm nhẹ. (Spontaneous behavior without a clear plan might cause some slight misunderstandings.)",
    exampleGenz: "Mỗi lần sếp mắng là mặt nó tự động bật chế độ nụ cười vô tri, không biết sợ là gì.",
    translationToEnglish: "Every time the boss scolds him, his face automatically enters a state of blank, mindless smiling."
  },
  {
    id: "oai-ca-chuong",
    term: "Oải cả chưởng / Mắc oải",
    vietnameseMeaning: "Lời thán thở thể hiện tinh thần mệt bã người, chán nản cùng cực, ngao ngán đến mức bất lực tuyệt đối trước sự cố bất ngờ hoặc một ai đó phiền phức.",
    englishMeaning: "An expressive exclamation showing extreme exhaustion, listlessness, or profound exasperated sigh at a frustrating situation.",
    origin: "Tiếng lóng phát triển từ miền Bắc Việt Nam, nhanh chóng hòa cùng phong cách 'Kiệt quệ' của giới văn phòng làm việc văn minh đầy áp lực 2025/2026.",
    exampleProfessional: "Tôi cảm thấy tương đối mệt mỏi và không còn động lực tiếp quản các trường hợp tương tự. (I feel relatively exhausted and no longer motivated to handle similar cases.)",
    exampleGenz: "Sáng thứ Hai vừa mở mắt ra đã thấy đối tác báo hủy lịch hẹn đột suất, đúng là oải cả chưởng.",
    translationToEnglish: "Just opened my eyes on Monday morning to see the client unexpectedly cancel our meeting. Absolutely exhausted by life."
  }
];

// Merge by stable ID so an updated warehouse entry replaces an older inline definition.
// This prevents duplicate trend candidates and conflicting meanings (notably “sít rịt”).
const mergedTrendItems = new Map<string, TrendItem>();
trendDictionary.forEach(item => {
  mergedTrendItems.set(item.id, { ...item, category: item.category || "slang" });
});
KHO_TREND_2026_ITEMS.forEach(item => {
  mergedTrendItems.set(item.id, { ...item });
});
CHINESE_IDIOMS.forEach(idiom => {
  mergedTrendItems.set(idiom.id, { ...idiom, category: "idiom" as const });
});
NIEN_DAI_TRENDS.forEach(item => {
  mergedTrendItems.set(item.id, { ...item, category: "nien_dai" as const });
});
RECENT_VIETNAMESE_TRENDS.forEach((item) => mergedTrendItems.set(item.id, item));
trendDictionary = Array.from(mergedTrendItems.values());

function analyzeTranslationContext(sampleText: string) {
  const textLower = (sampleText || "").toLowerCase();

  const emotions: string[] = [];
  const speechActs: string[] = [];
  const situations: string[] = [];

  if (/(气死|生气|发火|恼火|炸了|你没病吧|有病|混蛋|走开|烦死|angry|furious|pissed|mad|annoyed|bothered|done with|shut up|get out|what is wrong with you|tức|điên|phát điên|bộc phát|điên máu|tức giận|tức muốn|bực)/i.test(textLower)) {
    emotions.push("anger", "annoyance");
    speechActs.push("than_phiền", "bộc_phát");
  }

  if (/(真的假的|不会吧|太离谱|难以置信|开什么玩笑|吓死|震惊|怎么会|假|胡说|unbelievable|cannot believe|you cannot be serious|no way|are you kidding|for real|shocked|speechless|nobody will believe|sốc|bất ngờ|ngỡ ngàng|ngơ ngác|bật ngửa|thật không|xịt keo|điếng người|không thể tin)/i.test(textLower)) {
    emotions.push("disbelief", "shock");
    speechActs.push("phản_ứng", "cảm_thán");
  }

  if (/(我服了|真是服了|受不了|没救|无语|累死|摊牌|做不到|没办法|搞不定|为什么都|怎么又是我|全是我|i am done|cannot take this|give up|exhausted|helpless|why do i have to|everything falls on me|save me|bất lực|oải|cạn lời|chịu thua|cứu|cứu tôi|mệt mỏi|ngao ngán|kiệt quệ)/i.test(textLower)) {
    emotions.push("helplessness", "exhaustion");
    speechActs.push("than_vãn", "buông_xuôi");
  }

  if (/(丢死人|地缝|尴尬|难堪|丢脸|没脸|做作|embarrassed|cringe|awkward|mortified|get me out|dig a hole|xấu hổ|quê|độn thổ|khó xử|gượng gạo|xịt keo)/i.test(textLower)) {
    emotions.push("embarrassment", "awkwardness");
    speechActs.push("ngượng_ngùng", "cầu_thoát");
  }

  if (/(阴阳怪气|可真行|厉害啊|酸|嘲笑|讽刺|sarcastic|ironic|yeah right|good job|smooth|mỉa mai|cà khịa|châm biếm|được lắm|khéo thật)/i.test(textLower)) {
    emotions.push("sarcasm", "mockery");
    speechActs.push("cà_khịa", "bóc_phốt");
  }

  if (/(为什么都 me 做|为什么 show me làm|为什么都让我做|一个人做|全部是我|自己做|why do i have to do everything|do it all by myself|everything falls on me|one man show|một mình tôi|tự làm hết|gánh team|gánh hết|mình tôi làm)/i.test(textLower)) {
    situations.push("doing_everything_alone");
    emotions.push("helplessness");
  }

  if (/(突然|种菜|卖|广告|转折|out of nowhere|suddenly|pivot|commercial|ad|bẻ lái|tự nhiên|đột ngột|quảng cáo|laura cà phê)/i.test(textLower)) {
    situations.push("sudden_topic_change", "advertising_pivot");
  }

  if (/(八卦|吃瓜群[众眾]|围观吃瓜|圍觀吃瓜|听说|悄悄话|爆料|gossip|spill the tea|drama|hóng hớt|nhiều chuyện|hóng drama|bóc phốt|hóng)/i.test(textLower)) {
    situations.push("gossip");
    emotions.push("disbelief");
  }

  if (/(想逃|快走|离远|开什么玩笑|走人|get me out of here|run away|escape|stop the car|dừng xe|cho tôi xuống|trốn|chạy ngay|thoát|muốn trốn)/i.test(textLower)) {
    situations.push("wanting_to_escape");
    emotions.push("embarrassment");
  }

  // 10/2026 Detection Patterns:
  // Kế hoạch lâu chưa làm -> Dự án ma
  if (/(计划|打算|至今未|还没去|搁置|postponed|never executed|long-stalled|dự định|kế hoạch|chưa đi được|mãi chưa làm|chưa thực hiện|dự án ma)/i.test(textLower)) {
    situations.push("stalled_plan");
    speechActs.push("than_vãn", "cà_khịa");
  }

  // Khẩu thị tâm phi, ẩn ý thật -> Dịch cabin
  if (/(口是心非|其实想要|心里想|口口声声|said no but actually|actually wants|hidden motive|nói không cần|nói không giận|thực ra muốn|thực ra không vui|miệng nói|dịch cabin)/i.test(textLower)) {
    situations.push("hidden_motive");
    emotions.push("sarcasm");
    speechActs.push("bóc_phốt", "cà_khịa");
  }

  // Quá rảnh rỗi nghĩ trò kỳ quặc -> Đi làm công ty không em xin cho?
  if (/(太闲|闲得慌|吃饱撑的|too much free time|nothing better to do|quá rảnh|rảnh rỗi|nghĩ ra chuyện kỳ quặc|rảnh rỗi sinh nông nổi|đi làm công ty)/i.test(textLower)) {
    situations.push("overly_idle");
    emotions.push("sarcasm");
    speechActs.push("cà_khịa");
  }

  // Tiêu chuẩn kép, điều kiện bình thường đòi hỏi cao -> Công chúa phòng trọ
  if (/(住着单间|眼高手低|条件一般要求高|unrealistic standards|high maintenance|sống đơn giản nhưng|điều kiện bình thường|đòi hỏi cao|ở phòng trọ|công chúa phòng trọ|hoàng tử ký túc xá)/i.test(textLower)) {
    situations.push("high_demands_modest_means");
    emotions.push("mockery");
    speechActs.push("châm_biếm");
  }

  // Khí chất, phong độ tự nhiên -> Bá khí / Aura
  if (/(气场|霸气|气势|charm|aura|presence|charisma|khí chất|phong độ|bá khí|sức hút đặc biệt)/i.test(textLower)) {
    situations.push("aura_presence");
    emotions.push("admiration");
    speechActs.push("khen_ngợi");
  }

  // Cố tình tạo khoảnh khắc kiếm điểm ngầu (làm màu) -> Farm aura
  if (/(farm aura|tạo nét|kiếm điểm ngầu|làm màu|farming aura|cố tình diễn)/i.test(textLower)) {
    situations.push("farm_aura_staging");
    speechActs.push("cà_khịa", "châm_biếm");
  }

  // Mưa gió mệt mỏi uể oải -> Hồi chiều mưa oải cả chưởng
  if (/(连阴雨|下雨下得烦|疲惫|rainy|gloomy weather|rain non stop|mưa liên miên|mưa dầm dề|trời mưa|mệt mỏi|uể oải)/i.test(textLower)) {
    situations.push("rainy_exhaustion");
    emotions.push("exhaustion");
    speechActs.push("than_vãn");
  }

  // Chuyện thực sự kỳ lạ, hy hữu, siêu thực khó tin (không dùng cho ngạc nhiên thông thường) -> Về kể không ai tin
  if (/(说出去都没人信|天方夜谭|surreal story|hard to believe|về kể không ai tin|khó tin đến mức|hy hữu|kỳ lạ đến mức không ai tin)/i.test(textLower)) {
    situations.push("unbelievable_story");
    emotions.push("disbelief");
  }

  // Cùng tham gia / ké kèo -> +1 máy
  if (/(算我一个|一起去|准备好|count me in|join|chuẩn bị xong|còn bạn thì sao|sẵn sàng|tham gia|\+1 máy)/i.test(textLower)) {
    situations.push("joining_in");
    emotions.push("excitement");
  }

  // Khít khao, sát rạt / Sát nút, sít sao trong gang tấc -> Sít rịt (Phương ngữ Nam Bộ; không mặc nhiên dùng cho may mắn/xui chung chung)
  if (/(好险|千钧一发|压哨|tight margin|close call|just in time|narrow escape|khít khao|sát rạt|sát nút|suýt soát|gang tấc|sít rịt)/i.test(textLower)) {
    situations.push("close_call");
    emotions.push("relief");
  }

  // Nói xấu sau lưng -> Nấu xói
  if (/(背后说坏话|嚼舌根|talk behind back|nói xấu sau lưng|nấu xói|bêu riếu)/i.test(textLower)) {
    situations.push("backstabbing_gossip");
    emotions.push("gossip");
  }

  return { emotions, speechActs, situations };
}

const fallbackByEmotion: Record<string, string[]> = {
  anger: ["cuu-toi", "oai-ca-chuong", "xit-keo"],
  annoyance: ["oai-ca-chuong", "cuu-toi", "ai-hoi-bo-truong"],
  disbelief: ["ba-noi-thiet-ha-ba-tho", "ve-ke-khong-ai-tin", "xit-keo"],
  shock: ["ba-noi-thiet-ha-ba-tho", "xit-keo"],
  helplessness: ["cuu-toi", "oai-ca-chuong"],
  exhaustion: ["oai-ca-chuong", "cuu-toi"],
  embarrassment: ["huong-noi-het-phan-doi", "dung-xe-di-phim", "xit-keo"],
  awkwardness: ["huong-noi-het-phan-doi", "dung-xe-di-phim"],
  sarcasm: ["dich-cabin-2026", "nghe-hop-ly-nhung-khong", "ai-hoi-bo-truong"],
  mockery: ["dich-cabin-2026", "di-lam-cong-ty", "cong-chua-phong-tro"],
  doing_everything_alone: ["cuu-toi", "oai-ca-chuong"],
  gossip: ["nau-xoi", "chi-gua", "dich-cabin-2026"],
  wanting_to_escape: ["huong-noi-het-phan-doi", "dung-xe-di-phim"],
  stalled_plan: ["du-an-ma"],
  hidden_motive: ["dich-cabin-2026"],
  overly_idle: ["di-lam-cong-ty"],
  high_demands_modest_means: ["cong-chua-phong-tro"],
  aura_presence: ["ba-khi-aura"],
  rainy_exhaustion: ["hoi-chieu-mua-oai-ca-chuong", "oai-ca-chuong"],
  unbelievable_story: ["ve-ke-khong-ai-tin", "ba-noi-thiet-ha-ba-tho"],
  joining_in: ["cong-mot-may"],
  close_call: ["sit-rit"],
  backstabbing_gossip: ["nau-xoi"]
};

function selectRelevantTrends(sampleText: string, style: StyleType, periodSetting: boolean, limit: number): TrendItem[] {
  const textLower = sampleText.toLowerCase();
  const frame = analyzeTranslationContext(textLower);

  const candidates = trendDictionary.filter(t => {
    if (t.status === "expired" || t.status === "deprecated") return false;
    if (t.category === "nien_dai") return false;
    if (periodSetting && t.periodSafe === false) return false;
    return true;
  });

  const isVietnameseInput = /[àáảãạâầấẩẫậăằắẳẵặnèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(textLower);

  const scored: { item: TrendItem; score: number; hasContext: boolean }[] = [];
  const situationMatches = new Set(frame.situations.flatMap((key) => fallbackByEmotion[key] || []));
  const emotionMatches = new Set(frame.emotions.flatMap((key) => fallbackByEmotion[key] || []));

  for (const item of candidates) {
    let score = 0;
    const mentioned = textLower.includes(item.term.toLowerCase());
    const matchesCue = Boolean(item.zhCue?.test(textLower));
    const matchesSituation = !item.zhCue && situationMatches.has(item.id);
    const matchesEmotion = !item.zhCue && emotionMatches.has(item.id);
    const hasContext = mentioned || matchesCue || matchesSituation || matchesEmotion;
    if (mentioned) score += 10;

    if (item.englishMeaning && textLower.includes(item.englishMeaning.toLowerCase().slice(0, 15))) score += 5;

    if (isVietnameseInput) {
      if (item.useWhen?.some(u => textLower.includes(u.toLowerCase()))) score += 6;
      if (item.emotionTags?.some(e => textLower.includes(e.toLowerCase()))) score += 4;
      if (item.speechActs?.some(s => textLower.includes(s.toLowerCase()))) score += 4;
    }

    if (matchesCue) score += 24;
    if (matchesSituation) score += 14;
    if (matchesEmotion) score += 8;
    if (periodSetting && item.periodSafe) score += 6;

    if (score > 0 && !item.avoidWhen?.some(a => textLower.includes(a.toLowerCase()))) {
      const confidence = item.confidence || 0.85;
      const freshness = item.freshnessScore || 0.85;
      scored.push({ item, score: score * confidence * freshness, hasContext });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const specific = scored.filter((candidate) => candidate.hasContext);
  const selected = specific.slice(0, limit).map((candidate) => candidate.item);

  console.log("[Trend Selector]", { style, detectedFrame: frame, selectedTrendIds: selected.map(t => t.id) });
  return selected;
}

function trendHints(sampleText: string, style: StyleType, novelGenre: string | undefined, trendIntensity: TrendIntensity, targetLang: string): string {
  if (targetLang !== "vi" || !allowsTrends(style) || trendIntensity === "off") return "";
  const passages = trendPassages(sampleText);
  if (!passages.length) return "";
  const periodSetting = ["ancient", "beast", "nien_dai"].includes(novelGenre || "");
  const limit = trendIntensity === "light" ? 2 : trendIntensity === "bold" ? 6 : 4;
  const direct = groundedSlang(passages, periodSetting);
  const trends = selectRelevantTrends(passages.join("\n"), style, periodSetting, limit);
  const catalog = trends.map((trend) => `${trend.term} — ${trend.vietnameseMeaning}${
    trend.exampleGenz ? ` (Ví dụ chuyển giọng: “${trend.exampleProfessional}” → “${trend.exampleGenz}”)` : ""
  }`);
  const suggestions = [...direct, ...catalog].slice(0, limit);
  if (!suggestions.length) return "";
  return `\n[SLANG GEN Z VIỆT NAM & CÂU TREND PHÙ HỢP VỚI ĐOẠN NÀY]
Ưu tiên áp dụng khéo léo các gợi ý dưới đây vào đúng câu có sắc thái tương ứng để bản dịch vừa dễ hiểu ngay vừa sắc sảo, hài hước, đậm chất Gen Z Việt Nam. Đổi cách dùng linh hoạt để không lặp từ. Giữ đủ nghĩa gốc, vai vế và diễn biến. Câu đau thương hoặc trang trọng giữ nguyên giọng.
${suggestions.map((suggestion) => "- " + suggestion).join("\n")}\n`;
}

function buildTranslationStyleInstruction(params: {
  sourceLang: string;
  targetLang: string;
  style: StyleType;
  novelGenre?: string;
  novelPronoun?: string;
  fullContext?: string;
  humanMode?: boolean;
  trendIntensity?: TrendIntensity;
  emotionalIntensity?: EmotionalIntensity;
  contentSafetyMode?: ContentSafetyMode;
  enableTtsEmotionTags?: boolean;
  enableStoryNarration?: boolean;
}): string {
  const {
    sourceLang,
    targetLang,
    style,
    novelGenre,
    novelPronoun,
    humanMode = true,
    trendIntensity,
    emotionalIntensity,
    contentSafetyMode = "faithful",
    enableTtsEmotionTags = true,
    enableStoryNarration = false
  } = params;

  let styleInstruction = "";
  if (style === "professional") {
    styleInstruction = `Bạn là một chuyên gia dịch thuật song ngữ cao cấp, chuyên nghiệp và chính xác. Dịch văn bản với văn phong chuẩn mực, trang trọng, học thuật và tự nhiên nhất. Không sử dụng từ lóng internet.`;
  } else if (style === "office") {
    styleInstruction = `Bạn là một chuyên gia dịch thuật môi trường công sở quốc tế hiện đại. Dịch văn bản theo văn phong công sở chuyên nghiệp, lịch sự, nhã nhặn phù hợp viết email, báo cáo công việc.`;
  } else if (style === "daily") {
    styleInstruction = "Dịch sang tiếng Việt tự nhiên, dễ đọc theo đúng mức độ trang trọng và cảm xúc của nguyên tác.";
  } else if (style === "genz" || style === "cheeky_serious") {
    styleInstruction = `Bạn là biên dịch viên bản địa hóa kiêm biên kịch lời thoại chuyên phong cách "Cợt Nhả & Bắt Trend Gen Z Việt Nam 🇻🇳".
Mục tiêu kép BẮT BUỘC:
1. SÁNG NGHĨA, DỄ HIỂU NGAY LẦN ĐỌC ĐẦU TIÊN: Hiểu thấu ý gốc (ai làm gì, hàm ý mỉa mai/đá xoáy/bất lực là gì) rồi chuyển hẳn sang tiếng Việt đời thường trôi chảy, gọn gàng, có điểm rơi. TUYỆT ĐỐI tránh lối dịch word-by-word khô cứng hay ghép từ Hán-Việt gây khó hiểu.
2. GIÀU CHẤT HÀI HƯỚC, CHÂM BIẾM, DÍ DỎM & SLANG GEN Z VIỆT NAM: Chủ động thổi hồn cà khịa, đanh đá có duyên, đối đáp nảy lửa kiểu lồng tiếng TikTok / Threads Việt Nam vào các lượt thoại và tình huống trớ trêu, mỉa mai, khoe khoang, bất lực, sốc, quê độ, lật mặt hay trêu chọc.

[KHO SLANG GEN Z VIỆT NAM & LỐI NÓI CHÂM BIẾM ƯU TIÊN DÙNG ĐÚNG TÌNH HUỐNG]
- Bất lực / Ngán ngẩm / Khó đỡ: "cạn lời", "hết cứu", "u là trời", "oải cả chưởng", "tới công chuyện rồi", "cái này thì chịu hẳn", "xin phép được từ chối hiểu", "thôi mình xin phép né", "cứu tôi", "gòy xong / chếc gồi".
- Châm biếm / Cà khịa / Đá xoáy kiểu Threads & lồng tiếng: "ủa alo, ai cho phép?", "ai hỏi mà bộ trưởng trả lời", "cái nết này là sao?", "ủa rồi mắc gì?", "nói ít thôi diễn nhiều quá", "mỏ hỗn", "cợt nhả", "xà lơ" (nói linh tinh), "dữ liệu không khớp với server gốc" (nói sai sự thật/bịa), "miệng vặn ga đi trước, não lả lướt theo sau" (nói trước nghĩ sau), "khả năng tiếp thu có độ trễ" (chậm hiểu), "não tắt chế độ cập nhật" (cố chấp/bảo thủ), "đang tích lũy tài sản" (đang nghèo), "động lực thoái hóa" (lười), "đi làm công ty không em xin cho?" (cà khịa người quá rảnh), "thế mà lại hay" (bóc sự khẩu thị tâm phi), "dịch cabin" (bóc ẩn ý thật).
- Gây rắc rối / Xui xẻo / Pha xử lý ngớ ngẩn: "báo thủ", "báo đời", "một pha xử lý đi vào lòng đất", "xu cà na", "cạn phước", "kiếp nạn thứ 82", "dự án ma" (kế hoạch hứa suông mãi chưa làm).
- Sốc / Đứng hình / Quê độ / Muốn tẩu thoát: "xịt keo cứng ngắc", "quê muốn độn thổ", "hướng nội hết phần đời còn lại", "dừng xe đi cho tôi xuống", "về kể không ai tin", "thấy cấn cấn / hơi sus", "cringe" (ngượng giùm).
- Khen đỉnh / Làm màu / Lật kèo / Thần thái: "đỉnh nóc kịch trần", "cũng ra gì và này nọ đấy", "tuyệt đối điện ảnh", "farm aura" (tạo nét/kiếm điểm ngầu), "let him cook / cứ để nó cook" (để yên cho thể hiện), "slay", "peak", "mid" (tầm thường), "flop", "flex" (khoe khéo), "quay xe" (đổi ý/lật lời), "plot twist", "hẹ hẹ hẹ" (cười gian).
- Drama / Hóng chuyện / Tình cảm: "thu thập dữ liệu xã hội" / "hóng biến" / "hóng drama", "nấu xói" (nói xấu sau lưng), "delulu" (ảo tưởng), "red flag / green flag", "simp", "overthinking", "check var" (kiểm chứng/soi bằng chứng), "bạn ấy đã nói vậy thì ok đi", "trùng sinh tôi vào chùa quét lá đa".
- Trợ từ khẩu ngữ Việt tạo nhịp nói duyên dáng: dùng tự nhiên các từ đệm hợp vai vế như "chứ, đấy, nha, cơ à, thật đấy, luôn ấy, trời ơi, ghê chưa, nghe mà cấn...".

[NGUYÊN TẮC CÂN BẰNG]
- Chủ động dùng slang và lối châm biếm đa dạng giữa các câu (không lặp đi lặp lại một từ) mỗi khi ngữ cảnh có đất diễn (hài, mỉa mai, tranh cãi nhẹ, bóc phốt, khoe mẽ, bất lực, bất ngờ).
- Câu bi thương, tang sự, cấp cứu, nghiêm túc trang trọng thì giữ sự tôn trọng và tự nhiên, không đùa vô duyên.
- Với bối cảnh cổ đại / thú thế / niên đại: vẫn giữ trọn sự dí dỏm, châm biếm và khẩu ngữ Việt sắc bén ("cạn lời, quê muốn độn thổ, tới công chuyện, hết cứu, cái nết này, mỏ hỗn, báo đời, nói ít thôi diễn nhiều quá, thế mà lại hay, ai hỏi...") cùng đúng xưng hô cổ trang/thú thế (ta - ngươi, ta - chàng, ta - nàng), chỉ tránh các từ thuần công nghệ như "server", "Zalo", "công ty".`;
  } else if (style === "genz_us") {
    styleInstruction = `Bạn là biên dịch viên chuyên bản địa hóa tiếng lóng Anh-Mỹ sang tiếng Việt trẻ trung, tự nhiên và có duyên. Hãy chuyển đúng sắc thái của slang sang cách nói mà người Việt thực sự hiểu; có thể giữ nguyên một thuật ngữ như “rizz” hoặc “no cap” khi đó là dụng ý/điểm nhấn của câu, nhưng không chêm tiếng Anh ngẫu nhiên. Giữ nguyên độ tự tin, mỉa mai, hài hước hoặc thân mật của người nói.`;
  }

  let instructions = `${styleInstruction}\n\nBạn có nhiệm vụ dịch văn bản từ ngôn ngữ ${sourceLang} sang ${targetLang}.`;

  if (targetLang === "vi" && emotionalIntensity) {
    const emotionGuide = emotionalIntensity === "neutral"
      ? "Giữ cảm xúc tiết chế, không cường điệu thêm."
      : emotionalIntensity === "moderate"
      ? "Thể hiện sắc thái vừa phải, như lời nói đời thực."
      : emotionalIntensity === "intense"
      ? "Thể hiện rõ thái độ và cảm xúc mạnh khi nguyên tác có căn cứ."
      : "Đẩy cảm xúc, độ nảy của lời thoại và nhịp điệu lên cao khi nguyên tác kịch tính hoặc hài hước; không phóng đại nỗi đau ở cảnh bi thương.";
    instructions += `\n\n[CƯỜNG ĐỘ CẢM XÚC]: ${emotionGuide}`;
  }

  if (targetLang === "vi") {
    instructions += `

[THỨ TỰ ƯU TIÊN — ÁP DỤNG CHO MỌI VĂN PHONG]
1. Hiểu trọn nguyên tác trước: ai làm gì, với ai, vì sao, quan hệ, hàm ý mỉa mai/hài hước và điểm nhìn của từng câu. Giữ đủ sự kiện, ý phủ định, câu hỏi, cường độ cảm xúc và thành ngữ theo nghĩa tiếng Việt tự nhiên.
2. Diễn đạt lại bằng tiếng Việt sáng rõ, mạch lạc, dễ hiểu ngay lần đọc đầu tiên (tuyệt đối không dịch word-by-word hay giữ cấu trúc câu tiếng Trung gượng ép). Giữ tên, vai vế và cách gọi đã lưu. Khi chủ thể đã rõ ở câu liền trước, dùng ngôi ba hoặc lược chủ ngữ tự nhiên.
3. Với phong cách Gen Z và khi độ bắt trend đang bật: CHỦ ĐỘNG nâng cấp các câu thoại hài hước, cà khịa, châm biếm, khoe khoang, lật mặt, sốc hoặc bất lực bằng slang Gen Z Việt Nam thịnh hành, cách nói ngược dí dỏm và câu cảm thán lồng tiếng có điểm rơi. Câu bi thương hoặc trang trọng giữ nguyên sắc thái tôn trọng.
4. Đối chiếu câu cuối với nguyên tác để chắc chắn vừa ĐÚNG NGHĨA, DỄ HIỂU vừa GIÀU CHẤT DUYÊN & SLANG VIỆT (khi phong cách cho phép). Chỉ trả bản dịch cuối.

Ví dụ:
- “他听完愣住了。” → “Nghe xong, anh ấy sững người.” (câu kể trung tính)
- “看完他这番离谱的操作，我真无语了。” → “Nhìn pha xử lý đi vào lòng đất đó của hắn, tôi thật sự cạn lời luôn ấy.” (câu bất lực/cà khịa -> bung slang tự nhiên, dễ hiểu ngay)
- “你是不是太闲了，非得现在来找茬？” → “Bộ rảnh quá sinh nông nổi hay sao, đi làm công ty không tôi xin cho mà cứ phải canh lúc này tới kiếm chuyện vậy?” (câu mỉa mai -> châm biếm dí dỏm kiểu Gen Z VN)`;

    instructions += trendToneInstruction(style, trendIntensity ?? "bold") + contentToneInstruction(contentSafetyMode);

    instructions +=
      "\nGiữ nguyên chức năng của câu: phân biệt lời kêu cứu thật với tiếng cảm thán và nhận diện câu hỏi tu từ. Ví dụ, 救命 có thể là ‘Cứu với!’ khi gặp nguy hiểm hoặc ‘Trời ơi!’ khi chỉ cảm thán.\n" +
      (enableStoryNarration
        ? "6. QUY ĐỊNH VĂN PHONG KỂ CHUYỆN (DẪN TRUYỆN MỞ ĐẦU & TƯƠNG TÁC KHÁN GIẢ KẾT THÚC) [BẬT]:\n" +
          "   - **PHẦN MỞ ĐẦU (INTRO / LỜI DẪN KỂ CHUYỆN)**: BẮT BUỘC thêm hoặc chuyển hóa câu mở đầu thành phong cách kể chuyện lôi cuốn, sinh động (như người kể chuyện, review tóm tắt truyện/phim cuốn hút). Tự động dùng hoặc lồng ghép các lối dẫn chuyện tự nhiên như:\n" +
          "     + 'Câu chuyện kể về...'\n" +
          "     + 'Chuyện kể rằng...'\n" +
          "     + 'Mọi chuyện bắt đầu khi...'\n" +
          "     + 'Câu chuyện ngày hôm nay xoay quanh...'\n" +
          "     + 'Bộ phim/câu chuyện đưa chúng ta đến với...'\n" +
          "     -> Dẫn dắt mượt mà, gợi mở không gian và bối cảnh để lôi cuốn người nghe/người đọc ngay từ những giây đầu tiên.\n" +
          "   - **PHẦN KẾT THÚC (OUTRO / CÂU HỎI TƯƠNG TÁC KHÁN GIẢ & KÊU GỌI BÌNH LUẬN)**: BẮT BUỘC thêm một đoạn kết ngắn gọn, duyên dáng và thông minh nhằm tương tác trực tiếp với khán giả/độc giả, dựa trên đúng diễn biến và cao trào của đoạn kết:\n" +
          "     + Tự động đặt câu hỏi gợi mở, kích thích suy nghĩ hoặc bàn luận, ví dụ:\n" +
          "       * 'Liệu [tên nhân vật] có vượt qua được kiếp nạn/thử thách này? Các bạn nghĩ sao về quyết định của anh ấy/cô ấy? Hãy để lại bình luận chia sẻ suy nghĩ bên dưới nhé!'\n" +
          "       * 'Nếu rơi vào tình huống éo le như nhân vật chính, bạn sẽ lựa chọn ra sao? Đừng quên để lại cảm nghĩ và bấm theo dõi để đón chờ diễn biến tiếp theo!'\n" +
          "       * 'Cục diện sẽ đảo chiều ra sao trong phần tới? Bạn đứng về phe ai? Hãy comment thảo luận ngay bên dưới nhé!'\n" +
          "     + Lời kết tương tác phải tự nhiên, vừa vặn, khớp đúng cốt truyện vừa dịch, tạo cảm giác lôi cuốn và giữ chân khán giả.\n\n"
        : "6. QUY ĐỊNH VĂN PHONG KỂ CHUYỆN & LỜI DẪN [CHẾ ĐỘ NGUYÊN BẢN - KHÔNG TỰ Ý CHÈN LỜI DẪN NGOÀI]:\n" +
          "   - TUYỆT ĐỐI KHÔNG tự ý chèn thêm lời dẫn mở đầu (như 'Chuyện kể rằng...', 'Câu chuyện bắt đầu khi...', 'Bộ phim đưa chúng ta đến...') nếu văn bản gốc không có.\n" +
          "   - TUYỆT ĐỐI KHÔNG tự ý chèn thêm lời kết tương tác, câu hỏi bình luận hay kêu gọi theo dõi (như 'Liệu...?', 'Các bạn nghĩ sao? Hãy comment bên dưới nhé!') nếu văn bản gốc không có.\n" +
          "   - Giữ đầy đủ nội dung, thứ tự diễn biến và các đoạn văn của nguyên tác.\n\n") +
      (enableTtsEmotionTags
        ? "7. QUY ĐỊNH TỰ ĐỘNG THÊM CÁC TAG CẢM XÚC / AUDIO PROMPT CHO GIỌNG ĐỌC AI TTS:\n" +
          "   - BẮT BUỘC tự động phân tích ngữ cảnh, tâm lý, nét mặt, hành động và sắc thái cảm xúc của nhân vật / người dẫn chuyện trong từng câu thoại và lời dẫn để chèn chuẩn xác các Emotion/Audio Tags sau:\n" +
          "     + [laughter]: Sử dụng khi nhân vật bật cười, cười lớn, cười khúc khích, vui vẻ, 'Haha', 'Hì hì', 'khà khà', hoặc nói trong trạng thái vui mừng trêu chọc.\n" +
          "     + [sigh]: Sử dụng khi thở dài, thở hắt ra, thở phào nhẹ nhõm, ngán ngẩm, bất lực buông tiếng thở dài, mệt mỏi chán chường.\n" +
          "     + [surprise-ah]: Sử dụng khi ngạc nhiên, giật mình, sửng sốt, thốt lên kinh ngạc ('A!', 'Á!', 'Ủa!', 'Trời ơi!', 'Ôi!').\n" +
          "     + [question-ah]: Sử dụng khi thắc mắc, ngơ ngác, hỏi lại, chưa hiểu chuyện gì ('Hả?', 'Hở?', 'Sao cơ?', 'Thật sao?', 'Ủa là sao?').\n" +
          "     + [dissatisfaction-hnn]: Sử dụng khi bất mãn, hậm hực, khó chịu, khinh bỉ, khịt mũi, cáu kỉnh ('Hừ!', 'Hứ!', 'Hừm!', 'Xì!').\n" +
          "     + [snicker]: Sử dụng khi cười khẩy, cười nhạo, cười đểu, mỉa mai, châm chọc.\n" +
          "     + [gasp]: Sử dụng khi hít sâu một hơi khí lạnh, nín thở vì kinh hãi, hoảng hốt bàng hoàng.\n" +
          "     + [whisper]: Sử dụng khi thì thầm, nói nhỏ, nói lén lút, dặn dò bí mật, thì thào.\n" +
          "     + [crying]: Sử dụng khi nhân vật khóc, nức nở, thút thít, nghẹn ngào lệ rơi, uất ức.\n" +
          "     + [chuckle]: Sử dụng khi cười thầm, cười mỉm nhẹ nhàng, cười tủm tỉm.\n" +
          "     + [angry]: Sử dụng khi nhân vật giận dữ, quát tháo, gầm lên thịnh nộ, sôi máu.\n" +
          "     + [nervous]: Sử dụng khi ngập ngừng, ấp úng, lúng túng, bối rối, run rẩy.\n" +
          "   - Vị trí chèn: Đặt tag cảm xúc trong ngoặc vuông ngay trước hoặc xen kẽ trong câu thoại/lời dẫn tại vị trí bộc lộ cảm xúc đó để khi đưa vào hệ thống TTS AI giọng đọc sẽ phát ra âm thanh và biểu cảm sống động nhất.\n" +
          "   - Giữ nguyên vẹn định dạng chuẩn của các tag: [laughter], [sigh], [surprise-ah], [question-ah], [dissatisfaction-hnn], [snicker], [gasp], [whisper], [crying], [chuckle], [angry], [nervous].\n"
        : "7. QUY ĐỊNH VỀ TAG CẢM XÚC AI TTS: [ĐÃ TẮT BỞI NGƯỜI DÙNG]\n" +
          "   - TUYỆT ĐỐI KHÔNG tự chèn thêm các tag cảm xúc trong ngoặc vuông như [laughter], [sigh], [surprise-ah], [question-ah], [dissatisfaction-hnn], v.v. vào bản dịch.\n" +
          "   - Hãy dịch văn bản nguyên bản, thuần túy và mượt mà.\n") +
      "Với câu hỏi tu từ như 不是…吗 hoặc 难道…吗, giữ chức năng hỏi xác nhận hoặc chất vấn. Chọn cách hỏi tiếng Việt hợp khẩu khí của nhân vật.\n";
  }

  if (humanMode && targetLang === "vi" && (style === "genz" || style === "cheeky_serious")) {
    instructions +=
      "\n[CHẾ ĐỘ VIẾT NHƯ NGƯỜI THẬT – CỢT NHẢ, CHÂM BIẾM & BẮT TREND GEN Z]:\n" +
      "1. Viết câu Việt gọn, nảy, giàu nhịp nói như người Việt thật đang cà khịa hoặc kể chuyện cuốn hút; đọc một phát hiểu ngay, không lủng củng hay sặc mùi máy dịch.\n" +
      "2. Khi nguyên tác có sự trớ trêu, mỉa mai, khoe khoang, giả vờ, lật mặt, quê độ, bất lực hay chọc ghẹo, hãy CHỦ ĐỘNG làm bật độ hài và châm biếm bằng slang Gen Z Việt Nam, cách nói ngược dí dỏm và câu chốt có điểm rơi.\n" +
      "3. Thay đổi từ lóng linh hoạt giữa các câu (ví dụ luân phiên dùng cạn lời, hết cứu, tới công chuyện, ủa alo, xịt keo, quê muốn độn thổ, báo thủ, mỏ hỗn, xà lơ, xu cà na, thế mà lại hay, đỉnh nóc kịch trần, farm aura, delulu...) để thoại tự nhiên, không bị nhàm.\n" +
      "4. Giữ đúng mức độ thái độ của nhân vật: trêu nhẹ thì cà khịa duyên dáng, gắt thì sắc sảo; không tự ý gắn từ miệt thị thô tục khi nguyên tác không có.\n" +
      "5. Chốt xưng hô theo bối cảnh, tuổi tác và quan hệ (ưu tiên ma trận xưng hô hoặc thiết lập nhân vật đã lưu). Không tự chuyển sang ‘tao - mày’ nếu vai vế không hợp.\n" +
      "6. Giữ bố cục đoạn và dấu thoại có ý nghĩa. Trong văn xuôi được ngắt câu theo nhịp tiếng Việt cho sáng nghĩa; với phụ đề giữ đúng từng dòng.\n" +
      "7. Đọc lại thành tiếng: nếu câu nào còn khô như văn dịch sách giáo khoa ở đoạn đáng lẽ phải hài, hãy đánh bóng cho mặn mà và duyên hơn ngay!\n";
  }

  if (targetLang === "vi") {
    const genreGuides: Record<string, string> = {
      modern: "Chọn xưng hô hiện đại theo vai vế và mức độ thân thiết. Lời kể có thể dùng anh ấy, cô ấy, ông ấy hoặc tên riêng. Chỉ dùng những cách gọi như hắn hay ả khi có sắc thái tương ứng.",
      ancient: "Dùng xưng hô hợp vai vế cổ trang. Có thể dùng ta - ngươi trong đối thoại thông thường, ta - chàng hoặc ta - nàng với người yêu. Giữ tước vị và quan hệ sư đồ. Lời kể dùng chàng, nàng hoặc tên khi phù hợp.",
      beast: "Dùng cách gọi phù hợp với bộ tộc và quan hệ bạn lữ. Phân biệt 弟弟 (em trai hoặc đệ đệ), 小雌性 (giống cái nhỏ) và 雄兽 (thú đực, không phải gấu). Dùng thú hình và tinh hạch khi đúng thuật ngữ truyện.",
      abo: "Dùng các thuật ngữ ABO theo đúng nguyên tác: Alpha, Beta, Omega, Enigma, tin tức tố, tuyến thể, kỳ phát nhiệt và thuốc ức chế.",
      nien_dai: "Giữ xưng hô đúng thời đại và vai vế, ví dụ anh - em hoặc đồng chí - tôi. Dùng từ quen thuộc của truyện niên đại khi đúng nghĩa: theo quân, quân tẩu, thanh niên trí thức, tem phiếu, điểm công và đội sản xuất."
    };
    const genreGuide = novelGenre && genreGuides[novelGenre];
    instructions += "\n[CHỌN XƯNG HÔ KHI HỒ SƠ CHƯA QUY ĐỊNH]\n";
    instructions += genreGuide || "Xác định thời đại và quan hệ từ đoạn gốc. Dùng cách gọi trung tính hoặc tên riêng khi thiếu căn cứ.";
    if (novelPronoun && novelPronoun !== "auto") {
      instructions += `\nCặp xưng hô dự phòng của truyện: ${JSON.stringify(novelPronoun)}. Áp dụng khi phù hợp quan hệ trong lời thoại và chưa có quy tắc cho cặp này.`;
    }
    instructions += "\nNhững gợi ý trên nhường cho quy tắc nhân vật hoặc cặp đối thoại cụ thể đã lưu.";
  }

  return instructions;
}

const SHARED_DETECTION_SCHEMA_PROPERTIES = {
  detectedCharacters: {
    type: Type.ARRAY,
    description: "Chỉ ghi tên riêng của nhân vật có hành động, vai trò hoặc lời thoại. KHÔNG đưa từ xưng hô thân tộc/gia đình/chức danh chung (cha, mẹ, bố, má, daddy, mommy, 爸爸, 妈妈, 爹地, 妈咪, anh, chị, em, chồng, vợ, sư phụ, tổng tài, tiểu thư, thiếu gia...) vào đây — đưa vào detectedHonorifics. Vật phẩm, phần thưởng, địa danh và cấp bậc thuộc detectedTerms.",
    items: {
      type: Type.OBJECT,
      properties: {
        original: { type: Type.STRING },
        mapped: { type: Type.STRING },
        role: { type: Type.STRING, description: "Vai trò trong truyện, viết bằng tiếng Việt." },
        aliases: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Tên gốc khác hoặc biệt danh của cùng người có trong đoạn." },
        thirdPerson: { type: Type.STRING, description: "Cách nhắc đến riêng người này ở ngôi ba trong lời kể, ví dụ cô ấy hoặc nàng." }
      },
      required: ["original", "mapped", "role"]
    }
  },
  detectedHonorifics: {
    type: Type.ARRAY,
    description: "Danh sách từ xưng hô gia đình/thân tộc (cha, mẹ, bố, má, daddy, mommy, 爸爸, 妈妈, 爹地, 妈咪, ông, bà, anh, chị, chồng, vợ...), kính ngữ/chức danh chung (tiểu thư, thiếu gia, sư phụ, tổng tài...) hoặc danh xưng ngôi 3 phát hiện trong câu",
    items: {
      type: Type.OBJECT,
      properties: {
        original: { type: Type.STRING },
        mapped: { type: Type.STRING },
        type: { type: Type.STRING }
      },
      required: ["original", "mapped"]
    }
  },
  detectedTerms: {
    type: Type.ARRAY,
    description: "Thuật ngữ riêng có mặt trong đoạn gốc và đã được dịch trong đoạn này.",
    items: {
      type: Type.OBJECT,
      properties: {
        original: { type: Type.STRING },
        mapped: { type: Type.STRING },
        kind: { type: Type.STRING, enum: Object.keys(STORY_TERM_KINDS) },
        note: { type: Type.STRING, description: "Ghi chú ngữ cảnh ngắn nếu cần." }
      },
      required: ["original", "mapped", "kind"]
    }
  },
  detectedRelationships: {
    type: Type.ARRAY,
    description: "Cặp xưng hô song phương giữa các nhân vật đối thoại (A gọi B là gì, B gọi A là gì). Mỗi cặp chỉ ghi duy nhất 1 lần, không tạo dòng ngược",
    items: {
      type: Type.OBJECT,
      properties: {
        personA: { type: Type.STRING },
        personB: { type: Type.STRING },
        aToB: { type: Type.STRING },
        bToA: { type: Type.STRING },
        context: { type: Type.STRING, description: "Bối cảnh / quan hệ BẮT BUỘC BẰNG TIẾNG VIỆT (ví dụ: Bạn bè/Đồng hành, Vợ chồng, Mẹ con. CẤM TIẾNG ANH)" }
      },
      required: ["personA", "personB", "aToB"]
    }
  }
};

app.post("/api/translate", async (req, res) => {
  const controller = new AbortController();
  const { signal } = controller;
  res.once("close", () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    const {
      text,
      sourceLang = "zh",
      targetLang = "vi",
      style = "genz",
      novelGenre,
      novelPronoun,
      characterNames,
      honorificTerms,
      characterRelationships,
      glossary,
      recentCharacters,
      fullContext,
      storySummary,
      storyName,
      isSubtitle: rawIsSubtitle,
      isLongText: rawIsLongText,
      hasTimeOrSubtitle: rawHasTimeOrSubtitle,
      humanMode,
      trendIntensity = "bold",
      emotionalIntensity = "neutral",
      contentSafetyMode = "faithful",
      enableTtsEmotionTags = true,
      enableStoryNarration = false,
      includeInsights = true,
      updateStoryMemory = true,
      reviewTranslation = true
    } = req.body;

    const isChineseToVietnamese = sourceLang === "zh" && targetLang === "vi";
    const shouldReview = isChineseToVietnamese && reviewTranslation !== false;
    const dynamicTemp = allowsTrends(style) ? 0.65 : 0.3;

    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Văn bản không được để trống" });
    }

    let isSubtitle = rawIsSubtitle;
    let isLongText = rawIsLongText;
    let hasTimeOrSubtitle = rawHasTimeOrSubtitle;

    if (isSubtitle === undefined) {
      isSubtitle = SUBTITLE_TIMELINE.test(text);
    }
    if (isLongText === undefined) {
      isLongText = text.length > 8000 || text.split("\n").length > 50;
    }
    if (hasTimeOrSubtitle === undefined) {
      hasTimeOrSubtitle = isSubtitle || /\d\d:\d\d/.test(text);
    }
    const editStoryProse = isChineseToVietnamese && !isSubtitle && style !== "office" && style !== "professional";

    const cacheKey = crypto.createHash("sha256").update(JSON.stringify({
      text, sourceLang, targetLang, style, novelGenre, novelPronoun, characterNames,
      honorificTerms, characterRelationships, glossary, recentCharacters, fullContext, storySummary,
      storyName, isSubtitle, isLongText, hasTimeOrSubtitle, humanMode, trendIntensity,
      emotionalIntensity, contentSafetyMode, enableTtsEmotionTags, enableStoryNarration,
      includeInsights, updateStoryMemory, shouldReview
    })).digest("hex");

    const cached = translationCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      translationCache.delete(cacheKey);
      translationCache.set(cacheKey, cached);
      return res.json({ ...cached.result, cached: true });
    }
    if (cached) deleteCachedTranslation(cacheKey);

    const ai = getGeminiSDK();

    let systemInstruction = buildTranslationStyleInstruction({
      sourceLang, targetLang, style, novelGenre, novelPronoun,
      fullContext, humanMode, trendIntensity, emotionalIntensity, contentSafetyMode,
      enableTtsEmotionTags, enableStoryNarration
    });
    if (editStoryProse) systemInstruction += "\n\n" + STORY_PROSE_INSTRUCTIONS;

    if (targetLang === "vi") {
      let antiEnglishConstraint =
        "\n[QUY TẮC DÙNG TIẾNG ANH TRONG BẢN DỊCH TIẾNG VIỆT]:\n" +
        "- Không chêm liên từ hoặc câu đệm tiếng Anh như ‘But’, ‘And’, ‘So’, ‘Actually’, ‘Maybe’, ‘Because’, ‘No’, ‘Yes’ chỉ để làm màu.\n" +
        "- Ưu tiên tiếng Việt tự nhiên. Tuy nhiên, được giữ tên riêng, thuật ngữ chuyên môn và từ vay mượn/slang đã quen thuộc nếu đúng nghĩa, đúng ngữ cảnh. Với phong cách Gen Z, ưu tiên cách nói tiếng Việt phổ biến, dễ hiểu ngay trong câu.\n" +
        "- Với phong cách Chuyên Nghiệp, Công Sở và Giao Tiếp, tránh tiếng Anh không cần thiết; không dịch sai thuật ngữ chỉ để ép thuần Việt.\n";

      if (novelGenre === "ancient") {
        antiEnglishConstraint +=
          "- Với bối cảnh cổ đại, dùng từ ngữ hợp thời và giữ đúng tên riêng đã lưu.\n";
      }
      systemInstruction += antiEnglishConstraint;
    }

    const memory = createTranslationMemory({
      characterNames: Array.isArray(characterNames) ? characterNames : [],
      honorificTerms: Array.isArray(honorificTerms) ? honorificTerms : [],
      characterRelationships: Array.isArray(characterRelationships) ? characterRelationships : [],
      glossary: Array.isArray(glossary) ? glossary : [],
      recentCharacters: Array.isArray(recentCharacters) ? recentCharacters : []
    });

    if (storySummary && typeof storySummary === "string" && storySummary.trim().length > 0) {
      systemInstruction +=
        `\n[BỐI CẢNH CỐT TRUYỆN ĐÃ TÍCH LŨY CỦA TÁC PHẨM "${storyName || "Bộ truyện này"}"]:\n` +
        "- Tác phẩm này đã trải qua các tình tiết và diễn biến quan trọng trước đó như sau:\n" +
        "\"\"\"\n" + storySummary.slice(0, 4000) + "\n\"\"\"\n" +
        "- BẮT BUỘC: Bạn phải ghi nhớ và dựa vào bối cảnh cốt truyện tích lũy trên để hiểu rõ sự kiện tiếp diễn, giữ vững tâm lý và mối quan hệ giữa các nhân vật, duy trì xưng hô nhất quán và dịch mượt mà không làm lệch lạc cốt truyện.\n";
    }

    if (fullContext && typeof fullContext === "string" && fullContext.trim().length > 0) {
      systemInstruction +=
        "\n[BỐI CẢNH TOÀN BỘ VĂN BẢN ĐỂ THAM KHẢO NGỮ CẢNH & XƯNG HÔ]:\n" +
        "- Dưới đây là TOÀN BỘ văn bản gốc của dự án phim/truyện (hoặc các câu xung quanh) được cung cấp để bạn nắm chắc cốt truyện phát triển, giới tính thực, phong thái, và quan hệ nam-nữ hoặc vai vế của các nhân vật tham gia đối thoại:\n" +
        "\"\"\"\n" +
        "========================================================================\n" +
        "TOÀN BỘ BẢN THOẠI GỐC (DÙNG ĐỂ THAM KHẢO NGỮ CẢNH):\n" +
        fullContext.slice(0, 12000) + "\n" +
        "========================================================================\n" +
        "\"\"\"\n" +
        "- YÊU CẦU: Hãy tự mình đọc và phân tích kỹ lưỡng toàn bộ bản thoại trên. Hãy đối chiếu các nhân vật, mối quan hệ vợ-chồng, bạn đời (giống đực - giống cái trong truyện thú thế; phu quân - nương tử trong dã sử), chủ-tớ, sư-đồ hoặc đồng nghiệp để quy định ngôi xưng hô thật tự nhiên, chính xác nhất cho phần văn bản chính cần dịch dưới đây. Tránh tuyệt đối dịch rập khuôn rời rạc, làm lệch lạc ý nghĩa hay xưng hô nhảy lung tung từ đoạn trước sang đoạn sau.\n";
    }

    const insightFields = includeInsights ? {
      explanation: { type: Type.STRING, description: "Giải thích ngắn về những lựa chọn dịch đáng chú ý." },
      storyInsight: { type: Type.STRING, description: "Một bài học súc tích nếu đoạn dịch có cốt truyện." }
    } : {};
    const plotField = updateStoryMemory ? {
      plotSummaryUpdate: { type: Type.STRING, description: "Tóm tắt trong một câu diễn biến mới nếu đoạn dịch có cốt truyện." }
    } : {};

    if (isSubtitle) {
      systemInstruction +=
        "\n[BẮT BUỘC KHÔNG ĐƯỢC THIẾU DÒNG - BẢO TOÀN CẤU TRÚC PHỤ ĐỀ SRT/VTT]:\n" +
        "- Văn bản đầu vào là định dạng phụ đề (phổ biến dạng số thứ tự chỉ mục, mốc thời gian dạng '00:13:05,133 sang 00:13:06,499' và các câu hội thoại lẻ tẻ).\n" +
        "- Bạn bắt buộc phải duy trì 100% cấu trúc phụ đề này ở đầu ra dịch. Giữ nguyên toàn bộ số chỉ mục (ví dụ: '275', '276', '277', '278') và mọi mốc thời gian của từng phân đoạn chính xác đến từng ký tự, không được thay đổi, dịch hay lược bỏ mốc thời gian.\n" +
        "- TUYỆT ĐỐI KHÔNG ĐƯỢC GỘP DÒNG, không được nhảy cóc, không được bỏ qua bất kỳ một phân đoạn phụ đề nào dù là ngắn nhất. Nếu đầu vào của người dùng kết thúc ở phân đoạn chỉ mục thứ 278, đầu ra dịch của bạn cũng bắt buộc phải có đầy đủ phần dịch đứng ở vị trí thứ 278.\n" +
        "- Hãy dịch lần lượt từng phân đoạn một cách đầy đủ và trọn vẹn từ đầu cho tới cuối văn bản gốc.\n";
    } else if (isLongText) {
      systemInstruction +=
        "\n[KHÔNG ĐƯỢC DỊCH THIẾU - BẢO TOÀN SỐ DÒNG/ĐOẠN VĂN]:\n" +
        "- Văn bản nguồn khá dài. Bạn phải dịch một cách đầy đủ, chi tiết từ câu đầu tiên đến câu cuối cùng của văn bản.\n" +
        "- Tuyệt đối không tự ý cắt đuôi, không lược bỏ bớt các đoạn văn cuối, không tóm tắt hay kết thúc sớm.\n" +
        "- Giữ nguyên số lượng dòng trống rải rác hoặc cách xuống dòng của văn bản nguồn để người dùng dễ so sánh.\n";
    }

    if (hasTimeOrSubtitle) {
      systemInstruction +=
        "\n[BẮT BUỘC BẢO TOÀN GIỮ NGUYÊN 100% MỐC THỜI GIAN ĐÃ NHẬP - TUYỆT ĐỐI KHÔNG SỬA ĐỔI]:\n" +
        "- Văn bản đầu vào do người dùng cung cấp có chứa các mốc thời gian, giờ giấc (ví dụ dạng mốc phụ đề '00:13:05,133 đến 00:13:06,499' hoặc mốc giờ phút đơn lẻ '13:05', '12:52:03', v.v.).\n" +
        "- BẠN TUYỆT ĐỐI KHÔNG ĐƯỢC PHÉP TỰ Ý BIẾN ĐỔI, chỉnh sửa, dịch nghĩa, làm tròn, loại bỏ hay thêm bớt bất kỳ số liệu hay dấu ký tự nào trong các mốc thời gian đó. Hãy giữ nguyên gốc chính xác 100% từng con số, từng dấu hai chấm (:), dấu phẩy (,), dấu gạch nối hay mũi tên, khoảng trắng, v.v.\n" +
        "- Từng mốc thời gian mà người dùng đã nhập phải được gán lại đúng vị trí của nó trong kết quả dịch, nguyên trạng thái và hoàn toàn bất biến. Không được sai lệch hay tút bớt bất cứ ký tự nào.\n";
    }

    systemInstruction += `
[TRÍCH XUẤT TỪ PHẦN ĐANG DỊCH ĐỂ DÙNG Ở LẦN SAU]
- detectedCharacters: Chỉ ghi TÊN RIÊNG của nhân vật có căn cứ trong phần đang dịch. TUYỆT ĐỐI KHÔNG đưa các từ xưng hô gia đình, thân tộc, gọi thân mật hay chức danh chung (như cha, mẹ, bố, má, ba, daddy, mommy, 爸爸, 妈妈, 爹, 娘, 爹地, 妈咪, ông, bà, anh, chị, em, chồng, vợ, sư phụ, tổng tài, thiếu gia, tiểu thư, bệ hạ, hệ thống...) vào detectedCharacters — các từ đó thuộc detectedHonorifics. Tên riêng của đan dược, vũ khí, pháp bảo, vật phẩm và phần thưởng phải nằm ở detectedTerms với kind=item. Ví dụ 林晚 là nhân vật, 爹地/爸爸/妈妈 là danh xưng (detectedHonorifics), còn 大补丹 là vật phẩm. original là tên gốc, mapped là cách viết đã dùng, role là mô tả vai trò bằng tiếng Việt. Với người đã lưu, trả original đã biết kể cả khi nguồn dùng biệt danh. aliases là biệt danh được xác định là cùng nhân vật. thirdPerson chỉ lưu khi lời kể chỉ rõ đại từ đang nói đến nhân vật nào.
- detectedHonorifics: Ghi từ xưng hô gia đình/thân tộc (kinship: 爸爸, 妈妈, 爹地, 妈咪, cha, mẹ, daddy, mommy, ông, bà, chồng, vợ...), kính ngữ/chức danh chung (honorific: 小姐, 少爷, 师父, 总裁...) hoặc danh xưng ngôi ba (third_person) kèm cách dịch trong đoạn. Không ghi 他, 她, 他们 hay đại từ trần trụi vào bảng danh xưng.
- detectedTerms: Ghi tên trường (school), địa danh (place), địa điểm/sự kiện có tên riêng (scene), tổ chức (organization), khái niệm của hệ thống hoặc cấp bậc (system), vật phẩm/phần thưởng (item) hoặc thuật ngữ riêng (other). original phải có trong đoạn gốc, mapped là cách dịch thực sự đã dùng. Ưu tiên mục mới hoặc chưa chốt. Bỏ từ phổ thông, tên người, slang và cả câu văn.
- detectedRelationships: Chỉ ghi khi xác định được hai nhân vật có tên và chiều lời thoại. Dùng tên gốc cho personA và personB, ghi cách mỗi bên tự xưng và gọi đối phương theo mẫu “tôi - cậu”. Nếu chưa quan sát chiều ngược lại thì bỏ bToA. Không đoán từ một lời gọi đơn lẻ hoặc một đoạn tóm tắt cốt truyện.`;

    let trendGuide: { source: string; text: string } | undefined;
    function trendGuideFor(source: string): string {
      if (trendGuide?.source !== source) {
        trendGuide = { source, text: trendHints(source, style, novelGenre, trendIntensity, targetLang) };
      }
      return trendGuide.text;
    }

    const instructionFor = (segment: string, neighboringText = "") => systemInstruction +
      (isChineseToVietnamese ? chineseGrammarHints(segment) : "") +
      trendGuideFor(segment) +
      memory.prompt(segment, `${neighboringText}\n${typeof storySummary === "string" ? storySummary.slice(-500) : ""}`);

    let incompleteReview = false;
    let revisedTranslation = false;
    const reviewChanges: TranslationChange[] = [];

    function recordReviewChanges(changes: TranslationChange[]) {
      reviewChanges.push(...changes.slice(0, Math.max(0, 8 - reviewChanges.length)));
    }

    async function runReview(payload: object, source: string, surrounding = "", subtitle = false) {
      const format = subtitle
        ? "\nSoát lời thoại theo id. Chỉ trả replacements cho dòng cần sửa. Mỗi bản dịch thay thế vẫn nằm trên một dòng, đúng id ban đầu."
        : "\nNếu cần sửa, trả revisedText đầy đủ của đoạn hiện tại và giữ các đoạn xuống hàng. Có thể trả tối đa 3 changes gồm trích đoạn source, before, after. Chép đúng nguyên văn từng trích đoạn từ nguồn, bản nháp và bản sửa để đối chiếu.";
      const revisionFields = subtitle ? {
        replacements: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: { id: { type: Type.INTEGER }, translatedText: { type: Type.STRING } },
            required: ["id", "translatedText"]
          }
        }
      } : {
        revisedText: { type: Type.STRING },
        changes: {
          type: Type.ARRAY,
          maxItems: 3,
          items: {
            type: Type.OBJECT,
            properties: { source: { type: Type.STRING }, before: { type: Type.STRING }, after: { type: Type.STRING } },
            required: ["source", "before", "after"]
          }
        }
      };
      const genzReviewGuard = allowsTrends(style) && trendIntensity !== "off"
        ? "\n[GIỮ & NÂNG TẦM CHẤT GEN Z VIỆT NAM KHI SOÁT]\n" +
          "- Văn phong đang chọn là Cợt Nhả & Bắt Trend Gen Z Việt Nam. Sửa ngay câu nào tối nghĩa, lủng củng hoặc sặc mùi dịch máy thành tiếng Việt sáng rõ, đọc phát hiểu liền.\n" +
          "- TUYỆT ĐỐI KHÔNG xóa hay làm nhạt slang Gen Z Việt Nam, lối nói châm biếm, mỉa mai dí dỏm đã dùng đúng ngữ cảnh trong bản nháp (như cạn lời, báo thủ, xịt keo, quê muốn độn thổ, tới công chuyện, hết cứu, ủa alo, xà lơ, mỏ hỗn, quay xe, xu cà na, thế mà lại hay, đỉnh nóc kịch trần, farm aura, delulu...).\n" +
          "- Nếu một lượt thoại hài hước/cà khịa/bất lực trong bản nháp vẫn còn khô khan hoặc quá nghiêm túc, hãy chủ động nâng cấp bằng slang Việt Nam thịnh hành và nhịp thoại duyên dáng hơn mà vẫn giữ đủ nghĩa gốc.\n"
        : "";
      const reviewSystemInstruction = REVIEW_INSTRUCTIONS + format +
        genzReviewGuard +
        (editStoryProse && !subtitle ? "\n\n" + STORY_PROSE_INSTRUCTIONS : "") +
        trendToneInstruction(style, trendIntensity) + contentToneInstruction(contentSafetyMode) + trendGuideFor(source) +
        (enableStoryNarration && !subtitle ? "\nGiữ lời mở hoặc kết đã được yêu cầu ở đầu hoặc cuối đoạn." : "") +
        memory.prompt(source, surrounding);
      const reviewModels = [getHealthyModel(ENV_REVIEW_MODEL), ...FALLBACK_MODEL_SEQUENCE]
        .filter((model, index, list) => Boolean(model) && list.indexOf(model) === index)
        .slice(0, 2);

      for (let attempt = 0; attempt < reviewModels.length; attempt++) {
        const model = reviewModels[attempt];
        try {
          const response = await ai.models.generateContent(normalizeModelParams({
            model,
            contents: JSON.stringify(payload),
            config: {
              abortSignal: AbortSignal.any([signal, AbortSignal.timeout(75_000)]),
              httpOptions: { retryOptions: { attempts: 1 } },
              systemInstruction: reviewSystemInstruction,
              temperature: allowsTrends(style) ? 0.35 : 0.2,
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: { accepted: { type: Type.BOOLEAN }, invalidateMemory: { type: Type.BOOLEAN }, ...revisionFields },
                required: ["accepted"]
              }
            }
          }));
          signal.throwIfAborted();
          return readTranslationJson<ReviewDecision>(response);
        } catch (error) {
          signal.throwIfAborted();
          const isTimeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
          if (attempt < reviewModels.length - 1) {
            console.warn(`Soát bản dịch trên ${model} thất bại (${isTimeout ? "quá thời gian" : (error instanceof Error ? error.name : "lỗi phản hồi")}), chuyển sang ${reviewModels[attempt + 1]}...`);
            continue;
          }
          console.warn("Bỏ qua bước soát tự động (giữ bản dịch chính):", isTimeout ? "Quá thời gian phản hồi" : (error instanceof Error ? error.message : "Lỗi phản hồi"));
          return undefined;
        }
      }
      return undefined;
    }

    function invalidateDraftMemory(result: ModelTranslationOutput) {
      delete result.detectedRelationships;
      delete result.plotSummaryUpdate;
      delete result.storyInsight;
    }

    async function reviewTextResult(result: ModelTranslationOutput, source: string, before = "", after = "", priorTranslation = "") {
      const draft = typeof result.translatedText === "string" ? result.translatedText.trim() : "";
      if (!draft) throw new TranslationOutputError("Gemini trả bản dịch trống. Hãy thử lại.");
      result.translatedText = draft;
      if (shouldReview) {
        const audit = await runReview({ source, draft, before, after, priorTranslation }, source, `${before}\n${after}`);
        const revised = audit && readReviewedText(audit, source, draft);
        if (!revised) {
          incompleteReview = true;
          invalidateDraftMemory(result);
        }
        if (revised && revised !== draft) {
          recordReviewChanges(getReviewChanges(audit, source, draft, revised));
          result.translatedText = revised;
          revisedTranslation = true;
          if (audit.invalidateMemory === true) invalidateDraftMemory(result);
          delete result.explanation;
        }
      }
      if (isChineseToVietnamese && isCopiedChinese(source, result.translatedText)) {
        throw new TranslationOutputError("Gemini trả lại đoạn tiếng Trung chưa dịch. Hãy thử lại.");
      }
      return result;
    }

    let finalTranslatedText = "";
    let finalExplanation = "";
    let finalStoryInsight = "";
    let finalPlotSummaryUpdate = "";
    const normalizedText = text.replace(/\r\n?/g, "\n");

    let usedChunking = false;

    if (isSubtitle) {
      usedChunking = true;
      const { parts, translatableLines } = readSubtitle(text);

      if (translatableLines.length === 0) {
        return res.status(400).json({ error: "Không tìm thấy lời thoại trong phụ đề." });
      } else {
        const chunkSize = 70;
        const totalChunks = Math.ceil(translatableLines.length / chunkSize);
        const explanations: string[] = [];

        console.info(`[SEQUENTIAL SUBTITLE CHUNKING] Starting sequential translation of ${totalChunks} subtitle chunks (size: ${chunkSize}).`);

        const results = [];
        let prevPairs: { src: string; tgt: string }[] = [];

        for (let i = 0; i < totalChunks; i++) {
          const chunkLines = translatableLines.slice(i * chunkSize, (i + 1) * chunkSize);
          const promptInput = chunkLines.map((line, idx) => ({ id: idx, text: line.text }));
          const chunkSource = chunkLines.map((line) => line.text).join("\n");
          const ctxBefore = prevPairs.length
            ? "[NGỮ CẢNH TRƯỚC - CHỈ ĐỌC ĐỂ GIỮ MẠCH VÀ XƯNG HÔ, KHÔNG DỊCH LẠI, KHÔNG ĐƯA VÀO KẾT QUẢ]:\n" +
              prevPairs.map(p => "- " + p.src + "  =>  " + p.tgt).join("\n") + "\n\n"
            : "";
          const nextSrc = translatableLines.slice((i + 1) * chunkSize, (i + 1) * chunkSize + 3).map(l => l.text);
          const ctxAfter = nextSrc.length
            ? "\n\n[NGỮ CẢNH SAU - CHỈ ĐỌC, KHÔNG DỊCH]:\n" + nextSrc.map(t => "- " + t).join("\n")
            : "";
          const isFinalChunk = (i === totalChunks - 1);

          const modelToUse = getHealthyModel();
          const schemaProps: any = {
            translations: {
              type: Type.ARRAY,
              description: "Mảng danh sách bản dịch ứng với id tương thích chính xác.",
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.INTEGER },
                  translatedText: { type: Type.STRING }
                },
                required: ["id", "translatedText"]
              }
            },
            ...SHARED_DETECTION_SCHEMA_PROPERTIES,
            ...(isFinalChunk ? insightFields : {}),
            ...(isFinalChunk ? plotField : {})
          };

          const response = await generateContentWithRetry(ai, {
            model: modelToUse,
            contents: ctxBefore + "Dưới đây là danh sách các câu thoại trong tệp phụ đề (Phần " + (i + 1) + " trên " + totalChunks + "). Hãy dịch chính xác các câu thoại này sang ngôn ngữ đích, đảm bảo bối cảnh tự nhiên, nhất quán xưng hô và chuẩn xác thể loại:\n\n" + JSON.stringify(promptInput) + ctxAfter,
            config: {
              abortSignal: signal,
              systemInstruction: instructionFor(chunkSource, prevPairs.map((pair) => pair.src).join("\n")) +
                "\n\n[QUY TẮC CHO PHẦN PHỤ ĐỀ " + (i + 1) + " TRÊN " + totalChunks + "]:\n" +
                "- Nhận danh sách JSON gồm 'id' và 'text'. Dịch từng câu thoại thật tự nhiên, chuẩn phong cách.\n" +
                "- Trả về mảng JSON 'translations' gồm các phần tử có 'id' tương ứng và 'translatedText'.\n" +
                "- Trả về đủ " + chunkLines.length + " câu thoại, không gộp câu, không bỏ sót câu nào.\n" +
                "- Bảo toàn các thẻ phụ đề: <i>...</i>, <b>...</b>, {\\an8}, {\\pos(...)}, dấu gạch '- ', nốt nhạc '♪'.",
              temperature: dynamicTemp,
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: schemaProps,
                required: ["translations"]
              }
            }
          });

          const chunkResult = readTranslationJson<ModelTranslationOutput>(response);
          const translations: { id: number; translatedText?: string }[] = Array.isArray(chunkResult.translations)
            ? chunkResult.translations
            : [];
          const ids = new Set(translations.map((item) => Number(item?.id)));
          const firstId = ids.size === chunkLines.length && !ids.has(0) && ids.has(chunkLines.length) ? 1 : 0;
          let resMap = new Map<number, string>();

          for (const item of translations) {
            const id = Number(item?.id) - firstId;
            if (Number.isInteger(id) && id >= 0 && id < chunkLines.length &&
                typeof item?.translatedText === "string" && item.translatedText.trim() && !/[\r\n]/.test(item.translatedText.trim())) {
              if (resMap.has(id)) throw new TranslationOutputError("Gemini trả trùng số dòng lời thoại. Hãy thử lại.");
              resMap.set(id, item.translatedText.trim());
            }
          }

          if (resMap.size !== chunkLines.length) {
            return res.status(502).json({ error: `Gemini trả thiếu lời thoại ở phần ${i + 1}/${totalChunks}. Hãy thử dịch lại.` });
          }

          const reviewLines = chunkLines.map((line, id) => ({ id, source: line.text, draft: resMap.get(id)! }));
          if (shouldReview) {
            const audit = await runReview({ lines: reviewLines, before: prevPairs, after: nextSrc }, chunkSource,
              [...prevPairs.map((pair) => pair.src), ...nextSrc].join("\n"), true);
            const revised = audit && readReviewedSubtitles(audit, reviewLines);
            if (!revised) {
              incompleteReview = true;
              invalidateDraftMemory(chunkResult);
            }
            if (revised && reviewLines.some((line) => revised.get(line.id) !== line.draft)) {
              recordReviewChanges(reviewLines.flatMap((line) => {
                const after = revised.get(line.id)!;
                return after === line.draft ? [] : getReviewChanges(audit, line.source, line.draft, after);
              }));
              resMap = revised;
              revisedTranslation = true;
              if (audit.invalidateMemory === true) invalidateDraftMemory(chunkResult);
              delete chunkResult.explanation;
            }
          }
          if (isChineseToVietnamese && reviewLines.some((line) => isCopiedChinese(line.source, resMap.get(line.id)!))) {
            throw new TranslationOutputError(`Phụ đề phần ${i + 1}/${totalChunks} còn lời thoại tiếng Trung chưa dịch. Hãy thử lại.`);
          }

          for (const [id, translated] of resMap) parts[chunkLines[id].index] = translated;
          prevPairs = chunkLines.slice(-4).map((line, index) => ({
            src: line.text,
            tgt: resMap.get(chunkLines.length - Math.min(4, chunkLines.length) + index)!
          }));
          memory.learn(chunkResult, chunkSource, [...resMap.values()].join("\n"));
          results.push(chunkResult);
        }

        const subtitlePlotUpdates: string[] = [];
        for (const chunkResult of results) {
          if (chunkResult.explanation && chunkResult.explanation.trim() && chunkResult.explanation.trim().toLowerCase() !== "ok") {
            explanations.push(chunkResult.explanation);
          }

          if (chunkResult.storyInsight && chunkResult.storyInsight.trim()) {
            const candidate = chunkResult.storyInsight.trim();
            if (!finalStoryInsight || candidate.length > finalStoryInsight.length) {
              finalStoryInsight = candidate;
            }
          }
          if (chunkResult.plotSummaryUpdate && chunkResult.plotSummaryUpdate.trim()) {
            subtitlePlotUpdates.push(chunkResult.plotSummaryUpdate.trim());
          }
        }

        if (subtitlePlotUpdates.length > 0) {
          finalPlotSummaryUpdate = subtitlePlotUpdates.slice(0, 3).join(" ");
        }

        finalTranslatedText = parts.join("");
        finalExplanation = explanations.join("; ");
      }
    } else if (isLongText && normalizedText.length > 14000) {
      const chunks = splitLongTranslation(normalizedText);
      if (chunks.length > 1) {
        usedChunking = true;
        console.info("[SEQUENTIAL CHUNKING] Starting sequential translation of " + chunks.length + " long text chunks.");

        const results = [];

        for (let i = 0; i < chunks.length; i++) {
          const chunkTextVal = chunks[i].text;
          const previousContext = i > 0 ? chunks[i - 1].text.slice(-500) : "";
          const followingContext = chunks[i + 1]?.text.slice(0, 400) || "";
          const prevTranslatedTail = i > 0 ? String(results[i - 1]?.chunkResult?.translatedText || "").slice(-500) : "";
          let promptContent = previousContext
            ? `[NGỮ CẢNH ĐOẠN TRƯỚC ĐÓ - CHỈ ĐỌC ĐỂ BẮT MẠCH XƯNG HÔ VÀ GIỮ GIỌNG VĂN, TUYỆT ĐỐI KHÔNG DỊCH]:\nBản gốc: "...${previousContext}"\nBản dịch đã có: "...${prevTranslatedTail}"\n\n[PHẦN VĂN BẢN CHÍNH BẮT BUỘC PHẢI DỊCH] (Phần ${i + 1} trên ${chunks.length}):\n${chunkTextVal}`
            : `Văn bản gốc (Phần ${i + 1} trên ${chunks.length}):\n\n${chunkTextVal}`;
          if (followingContext) promptContent += `\n\n[NGỮ CẢNH SAU — CHỈ ĐỌC, KHÔNG DỊCH]:\n${followingContext}`;

          let chunkInstruction = instructionFor(chunkTextVal, `${previousContext}\n${followingContext}`) +
            "\n\n[QUY TẮC PHÂN ĐOẠN CHUNK " + (i + 1) + " TRÊN " + chunks.length + "]: Bạn đang dịch phần " + (i + 1) + " trên " + chunks.length + " của một chương truyện hoặc tài liệu.\n" +
            "- Hãy dịch thật đầy đủ, không gộp đoạn, giữ nguyên xuống dòng, không bỏ quên bất cứ câu nào.";

          if (enableStoryNarration) {
            if (i === 0) {
              chunkInstruction += "\n- [LỜI DẪN KỂ CHUYỆN]: Đây là CHUNK ĐẦU TIÊN (MỞ ĐẦU). Bạn CHỈ được thêm câu mở đầu (Intro) ở đầu đoạn. TUYỆT ĐỐI KHÔNG thêm câu kết (Outro) ở cuối đoạn này vì tác phẩm còn tiếp diễn.";
            } else if (i === chunks.length - 1) {
              chunkInstruction += "\n- [LỜI DẪN KỂ CHUYỆN]: Đây là CHUNK CUỐI CÙNG (KẾT THÚC). TUYỆT ĐỐI KHÔNG thêm câu mở đầu (Intro). Bạn CHỈ được thêm câu kết lắng đọng (Outro) ở cuối đoạn này để khép lại toàn bộ tác phẩm.";
            } else {
              chunkInstruction += "\n- [LỜI DẪN KỂ CHUYỆN]: Đây là CHUNK Ở GIỮA. TUYỆT ĐỐI KHÔNG thêm cả Intro lẫn Outro. Chỉ dịch nối tiếp liền mạch tự nhiên.";
            }
          }

          const response = await generateContentWithRetry(ai, {
            model: getHealthyModel(),
            contents: promptContent,
            config: {
              abortSignal: signal,
              systemInstruction: chunkInstruction,
              temperature: dynamicTemp,
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  translatedText: { type: Type.STRING },
                  ...SHARED_DETECTION_SCHEMA_PROPERTIES,
                  ...(i === chunks.length - 1 ? insightFields : {}),
                  ...plotField
                },
                required: ["translatedText"]
              }
            }
          });

          const chunkResult = await reviewTextResult(readTranslationJson<ModelTranslationOutput>(response), chunkTextVal,
            previousContext, followingContext, prevTranslatedTail);
          memory.learn(chunkResult, chunkTextVal, chunkResult.translatedText);
          results.push({ chunkResult });
        }

        const explanations: string[] = [];
        const longTextPlotUpdates: string[] = [];

        const translatedChunks = results.map((res, i) => {
          const { chunkResult } = res;
          if (chunkResult.explanation && chunkResult.explanation.trim() && chunkResult.explanation.trim().toLowerCase() !== "ok") {
            explanations.push(chunkResult.explanation);
          }
          if (chunkResult.storyInsight && chunkResult.storyInsight.trim()) {
            const candidate = chunkResult.storyInsight.trim();
            if (!finalStoryInsight || candidate.length > finalStoryInsight.length) {
              finalStoryInsight = candidate;
            }
          }
          if (chunkResult.plotSummaryUpdate && chunkResult.plotSummaryUpdate.trim()) {
            longTextPlotUpdates.push(chunkResult.plotSummaryUpdate.trim());
          }

          return chunkResult.translatedText.trim() + chunks[i].separator;
        });

        if (longTextPlotUpdates.length > 0) {
          finalPlotSummaryUpdate = longTextPlotUpdates.slice(0, 3).join(" ");
        }

        finalTranslatedText = translatedChunks.join("");
        finalExplanation = explanations.join("; ");
      }
    }

    if (!usedChunking) {
      const response = await generateContentWithRetry(ai, {
        model: getHealthyModel(),
        contents: `Văn bản gốc: "${text}"`,
        config: {
          abortSignal: signal,
          systemInstruction: instructionFor(text),
          temperature: dynamicTemp,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translatedText: { type: Type.STRING, description: "The translated output string matching the specific style configured." },
              ...SHARED_DETECTION_SCHEMA_PROPERTIES,
              ...insightFields,
              ...plotField
            },
            required: ["translatedText"]
          }
        }
      });

      const result = await reviewTextResult(readTranslationJson<ModelTranslationOutput>(response), text);
      finalTranslatedText = result.translatedText || "";
      finalExplanation = result.explanation || "";
      if (typeof finalTranslatedText === "string") memory.learn(result, text, finalTranslatedText);
      finalStoryInsight = result.storyInsight || "";
      finalPlotSummaryUpdate = result.plotSummaryUpdate || "";
    }

    signal.throwIfAborted();
    if (typeof finalTranslatedText !== "string" || !finalTranslatedText.trim()) {
      return res.status(502).json({ error: "Gemini trả về bản dịch trống. Hãy thử dịch lại." });
    }
    if (!includeInsights) {
      finalExplanation = "";
      finalStoryInsight = "";
    }
    if (!updateStoryMemory) finalPlotSummaryUpdate = "";

    const result: TranslateResponse = {
      status: "success",
      translatedText: finalTranslatedText,
      explanation: finalExplanation,
      ...memory.detected,
      reviewStatus: shouldReview ? (incompleteReview ? "incomplete" : revisedTranslation ? "revised" : "checked") : undefined,
      reviewChanges: reviewChanges.length ? reviewChanges : undefined,
      storyInsight: finalStoryInsight || "",
      plotSummaryUpdate: finalPlotSummaryUpdate || ""
    };
    if (!incompleteReview) cacheTranslation(cacheKey, result);
    res.json(result);

  } catch (error: any) {
    if (signal.aborted) return;
    if (error instanceof TranslationOutputError) return res.status(502).json({ error: error.message });
    console.error("Lỗi dịch thuật:", error);
    const errStr = String(error?.message || error?.stack || error || "");
    const isOverloaded = errStr.includes("503") || errStr.includes("UNAVAILABLE") ||
                         errStr.includes("high demand") || errStr.includes("overload") || errStr.includes("quá tải");
    const isQuota = errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED") ||
                    errStr.includes("Quota exceeded") || errStr.includes("limit") || errStr.includes("exhausted");

    const isTransientBusy = isOverloaded || isQuota;
    let retryAfter = isOverloaded ? 3 : 5;
    if (isQuota) {
      const secMatch = errStr.match(/Please retry in ([\d\.]+)s/i);
      if (secMatch) {
        retryAfter = Math.ceil(parseFloat(secMatch[1]));
      } else {
        const detailMatch = errStr.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
        if (detailMatch) retryAfter = parseInt(detailMatch[1], 10);
      }
    }

    res.status(isTransientBusy ? (isOverloaded ? 503 : 429) : 500).json({
      error: formatAiErrorMessage(error),
      code: isOverloaded ? "SERVER_OVERLOADED" : (isQuota ? "RESOURCE_EXHAUSTED" : "GENERAL_ERROR"),
      retryAfter: isTransientBusy ? retryAfter : undefined
    });
  }
});

async function startServer() {
  const server = createServer(app);

  if (process.env.NODE_ENV !== "production" && !process.argv.includes("--production")) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        port: PORT,
        hmr: { server },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running at http://0.0.0.0:${PORT}`);
  });

  server.on("error", (err: any) => {
    console.error(`[SERVER LISTEN ERROR] Port ${PORT} error:`, err);
  });
}

startServer();
