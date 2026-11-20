import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import { CHINESE_IDIOMS } from "./src/idiomData.ts";
import { NIEN_DAI_TRENDS } from "./src/nienDaiData.ts";
import { KHO_TREND_2026_ITEMS } from "./src/khoTrend2026Data.ts";
import { getOrUpdateLiveTrends } from "./src/services/liveTrendsService.ts";
import crypto from "crypto";
import {
  TrendItem,
  TrendIntensity,
  EmotionalIntensity,
  CharacterName,
  StyleType,
  sanitizeVietnameseNote,
  cleanNameOrPronoun,
  deduplicateRelationships
} from "./src/types.ts";

// Shared unified helpers directly from types.ts (zero code duplication)
const cleanVietnameseRoleOrNote = sanitizeVietnameseNote;
const cleanNameOrPronounServer = cleanNameOrPronoun;
const deduplicateRelationshipsServer = (list: any[]): any[] => deduplicateRelationships(list).deduped;
import { setGlobalDispatcher, Agent } from "undici";

// Configure undici with high timeouts to resolve "Headers Timeout Errors" under Node.js fetch
setGlobalDispatcher(new Agent({
  headersTimeout: 300000,
  bodyTimeout: 300000,
  connectTimeout: 60000
}));

dotenv.config();

const translationCache = new Map<string, any>();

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
      throw new Error("GEMINI_API_KEY is missing. Please set it in Settings > Secrets.");
    }
    aiInstance = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return aiInstance;
}

const ENV_MODEL = process.env.GEMINI_MODEL;
// Use ultra-fast Flash-Lite models with active free-tier quotas and zero 503 high demand spikes
const DEFAULT_GEMINI_MODEL = (ENV_MODEL && ENV_MODEL !== "gemini-3.8-flash" && ENV_MODEL !== "gemini-2.5-flash")
  ? ENV_MODEL
  : "gemini-flash-lite-latest";

const BASE_FALLBACKS = [
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite"
];
const FALLBACK_MODEL_SEQUENCE = (ENV_MODEL && !BASE_FALLBACKS.includes(ENV_MODEL) ? [ENV_MODEL, ...BASE_FALLBACKS] : BASE_FALLBACKS)
  .filter((m, idx, self) => Boolean(m) && self.indexOf(m) === idx);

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

  while (true) {
    try {
      const response = await ai.models.generateContent(params);
      if (params.model) modelCooldownUntil.delete(params.model);
      return response;
    } catch (error: any) {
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
        const waitMs = isHealthy ? 500 : Math.min(Math.max(retrySeconds * 1000, 2000), 10000);
        console.log(`[Gemini API Router] Switching from ${currentModel} to alternate model: ${nextModel} (waiting ${waitMs}ms)`);
        params.model = nextModel;
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }

      let delay = initialDelay * Math.pow(1.4, attempt - 1) * (1 + Math.random() * 0.3);
      if (delay > 6000) delay = 6000;
      if (delay < 1000) delay = 1000;

      console.log(`[Gemini API Status] Transient error on ${currentModel} (attempt ${attempt}/${maxAttempts}). Retrying in ${Math.round(delay)}ms...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
      continue;
    }
  }
}

function sanitizeTranslationOutput(
  text: string,
  targetLang: string = "vi",
  bypassCensorship: boolean = false,
  novelGenre?: string,
  style?: StyleType
): string {
  if (!text || typeof text !== "string") return text;
  if (targetLang !== "vi") return text;

  let cleaned = text;

  cleaned = cleaned.replace(/(?<!\p{L})con đực(?!\p{L})/giu, "giống đực");
  cleaned = cleaned.replace(/(?<!\p{L})bé đực(?!\p{L})/giu, "đệ đệ");
  cleaned = cleaned.replace(/(?<!\p{L})Bé đực(?!\p{L})/gu, "Đệ đệ");
  cleaned = cleaned.replace(/(?<!\p{L})BÉ ĐỰC(?!\p{L})/gu, "ĐỆ ĐỆ");

  // Chuẩn hóa "Tiểu Từ Tường" / "tiểu từ tính" -> "giống cái nhỏ"
  cleaned = cleaned.replace(/(?<!\p{L})tiểu từ (tường|tính)(?!\p{L})/giu, "giống cái nhỏ");
  cleaned = cleaned.replace(/(?<!\p{L})Tiểu [tT]ừ [tT](ường|ính)(?!\p{L})/gu, "Giống cái nhỏ");
  cleaned = cleaned.replace(/(?<!\p{L})TIỂU TỪ (TƯỜNG|TÍNH)(?!\p{L})/gu, "GIỐNG CÁI NHỎ");
  cleaned = cleaned.replace(/(?<!\p{L})tiểu thư tính(?!\p{L})/giu, "giống cái nhỏ");
  cleaned = cleaned.replace(/(?<!\p{L})Tiểu [tT]hư [tT]ính(?!\p{L})/gu, "Giống cái nhỏ");

  cleaned = cleaned.replace(/(?<!\p{L})Cứu (tôi|tui) với(?!\p{L})/gu, "Cứu với");
  cleaned = cleaned.replace(/(?<!\p{L})cứu (tôi|tui) với(?!\p{L})/gu, "cứu với");
  cleaned = cleaned.replace(/(?<!\p{L})Cứu (tôi|tui)(?!\p{L})/gu, "Cứu mạng");
  cleaned = cleaned.replace(/(?<!\p{L})cứu (tôi|tui)(?!\p{L})/gu, "cứu mạng");

  // Chỉ ép dịch thuần Việt các từ mượn phổ biến khi ở bối cảnh Cổ đại/Thú thế/Niên đại hoặc văn phong Nghiêm túc
  const isAncientOrBeast = novelGenre === "ancient" || novelGenre === "beast" || novelGenre === "nien_dai";
  const isTrendStyle = style === "genz" || style === "cheeky_serious" || style === "genz_us";

  if (isAncientOrBeast || !isTrendStyle) {
    cleaned = cleaned.replace(/(?<!\p{L})Tui(?!\p{L})/gu, "Tôi");
    cleaned = cleaned.replace(/(?<!\p{L})tui(?!\p{L})/gu, "tôi");
    cleaned = cleaned.replace(/(?<!\p{L})(?<!đầy\s+)Tớ(?!\p{L})/gu, "Tôi");
    cleaned = cleaned.replace(/(?<!\p{L})(?<!đầy\s+)tớ(?!\p{L})/gu, "tôi");

    const englishSlangMap: [RegExp, string][] = [
      [/(?<!\p{L})check var(?!\p{L})/giu, "kiểm tra"],
      [/(?<!\p{L})flex(?!\p{L})/giu, "khoe"],
      [/(?<!\p{L})flexing(?!\p{L})/giu, "khoe khoang"],
      [/(?<!\p{L})slay(?!\p{L})/giu, "xịn xò"],
      [/(?<!\p{L})cooked(?!\p{L})/giu, "tiêu rồi"],
      [/(?<!\p{L})rizz(?!\p{L})/giu, "sức hút"],
      [/(?<!\p{L})no cap(?!\p{L})/giu, "thật sự"],
      [/(?<!\p{L})glow up(?!\p{L})/giu, "lột xác"],
      [/(?<!\p{L})vibe(?!\p{L})/giu, "cảm giác"],
      [/(?<!\p{L})drama(?!\p{L})/giu, "sóng gió"]
    ];
    for (const [regex, replacement] of englishSlangMap) {
      cleaned = cleaned.replace(regex, replacement);
    }
  }

  const stageTermsMap: [RegExp, string][] = [
    [/(?<!\p{L})bát giai(?!\p{L})/giu, "cấp 8"],
    [/(?<!\p{L})Bát giai(?!\p{L})/gu, "Cấp 8"],
    [/(?<!\p{L})Bát Giai(?!\p{L})/gu, "Cấp 8"],
    [/(?<!\p{L})cửu giai(?!\p{L})/giu, "cấp 9"],
    [/(?<!\p{L})Cửu giai(?!\p{L})/gu, "Cấp 9"],
    [/(?<!\p{L})Cửu Giai(?!\p{L})/gu, "Cấp 9"],
    [/(?<!\p{L})thập giai(?!\p{L})/giu, "cấp 10"],
    [/(?<!\p{L})Thập giai(?!\p{L})/gu, "Cấp 10"],
    [/(?<!\p{L})Thập Giai(?!\p{L})/gu, "Cấp 10"],
    [/(?<!\p{L})thất giai(?!\p{L})/giu, "cấp 7"],
    [/(?<!\p{L})Thất giai(?!\p{L})/gu, "Cấp 7"],
    [/(?<!\p{L})Thất Giai(?!\p{L})/gu, "Cấp 7"],
    [/(?<!\p{L})lục giai(?!\p{L})/giu, "cấp 6"],
    [/(?<!\p{L})Lục giai(?!\p{L})/gu, "Cấp 6"],
    [/(?<!\p{L})Lục Giai(?!\p{L})/gu, "Cấp 6"],
    [/(?<!\p{L})ngũ giai(?!\p{L})/giu, "cấp 5"],
    [/(?<!\p{L})Ngũ giai(?!\p{L})/gu, "Cấp 5"],
    [/(?<!\p{L})Ngũ Giai(?!\p{L})/gu, "Cấp 5"],
    [/(?<!\p{L})tứ giai(?!\p{L})/giu, "cấp 4"],
    [/(?<!\p{L})Tứ giai(?!\p{L})/gu, "Cấp 4"],
    [/(?<!\p{L})Tứ Giai(?!\p{L})/gu, "Cấp 4"],
    [/(?<!\p{L})tam giai(?!\p{L})/giu, "cấp 3"],
    [/(?<!\p{L})Tam giai(?!\p{L})/gu, "Cấp 3"],
    [/(?<!\p{L})Tam Giai(?!\p{L})/gu, "Cấp 3"],
    [/(?<!\p{L})nhị giai(?!\p{L})/giu, "cấp 2"],
    [/(?<!\p{L})Nhị giai(?!\p{L})/gu, "Cấp 2"],
    [/(?<!\p{L})Nhị Giai(?!\p{L})/gu, "Cấp 2"],
    [/(?<!\p{L})nhất giai(?!\p{L})/giu, "cấp 1"],
    [/(?<!\p{L})Nhất giai(?!\p{L})/gu, "Cấp 1"],
    [/(?<!\p{L})Nhất Giai(?!\p{L})/gu, "Cấp 1"],
    [/(?<!\p{L})sơ giai(?!\p{L})/giu, "cấp sơ"],
    [/(?<!\p{L})trung giai(?!\p{L})/giu, "cấp trung"],
    [/(?<!\p{L})cao giai(?!\p{L})/giu, "cấp cao"]
  ];
  for (const [regex, replacement] of stageTermsMap) {
    cleaned = cleaned.replace(regex, replacement);
  }

  if (bypassCensorship) {
    const censorshipBypassMap: [RegExp, string][] = [
      [/(?<!\p{L})giết chết(?!\p{L})/giu, "tiễn đăng xuất"],
      [/(?<!\p{L})Giết chết(?!\p{L})/gu, "Tiễn đăng xuất"],
      [/(?<!\p{L})giết người(?!\p{L})/giu, "tiễn người ta đi thỉnh kinh"],
      [/(?<!\p{L})Giết người(?!\p{L})/gu, "Tiễn người ta đi thỉnh kinh"],
      [/(?<!\p{L})giết(?!\p{L})/gu, "tiễn đi"],
      [/(?<!\p{L})Giết(?!\p{L})/gu, "Tiễn đi"],
      [/(?<!\p{L})chết tiệt(?!\p{L})/giu, "bà cha nó"],
      [/(?<!\p{L})chết chóc(?!\p{L})/giu, "bay màu"],
      [/(?<!\p{L})chết(?!\p{L})/gu, "ngủm củ tỏi"],
      [/(?<!\p{L})Chết(?!\p{L})/gu, "Ngủm củ tỏi"],
      [/(?<!\p{L})đánh nhau(?!\p{L})/giu, "giao lưu võ thuật"],
      [/(?<!\p{L})đánh đập(?!\p{L})/giu, "tác động vật lý"],
      [/(?<!\p{L})đánh chết(?!\p{L})/giu, "tác động vật lý tới ngủm"],
      [/(?<!\p{L})bạo lực(?!\p{L})/giu, "tác động vật lý"],
      [/(?<!\p{L})máu me(?!\p{L})/giu, "siro dâu"],
      [/(?<!\p{L})đẫm máu(?!\p{L})/giu, "đẫm siro"],
      [/(?<!\p{L})máu(?!\p{L})/gu, "siro"],
      [/(?<!\p{L})Máu(?!\p{L})/gu, "Siro"],
      [/(?<!\p{L})tự tử(?!\p{L})/giu, "tự đăng xuất"],
      [/(?<!\p{L})Tự tử(?!\p{L})/gu, "Tự đăng xuất"],
      [/(?<!\p{L})tự sát(?!\p{L})/giu, "tự rút phích cắm"],
      [/(?<!\p{L})Tự sát(?!\p{L})/gu, "Tự rút phích cắm"],
      [/(?<!\p{L})đi tù(?!\p{L})/giu, "đi ăn cơm nhà nước"],
      [/(?<!\p{L})ngồi tù(?!\p{L})/giu, "mặc áo kẻ sọc"],
      [/(?<!\p{L})ma túy(?!\p{L})/giu, "mai thúy"],
      [/(?<!\p{L})thuốc phiện(?!\p{L})/giu, "bột mì"],
      [/(?<!\p{L})hiếp dâm(?!\p{L})/giu, "làm chuyện đồi bại"],
      [/(?<!\p{L})cưỡng bức(?!\p{L})/giu, "ép uổng con nhà người ta"],
      [/(?<!\p{L})tình dục(?!\p{L})/giu, "chuyện nhạy cảm"],
      [/(?<!\p{L})khốn nạn(?!\p{L})/giu, "khón nạn"],
      [/(?<!\p{L})Khốn nạn(?!\p{L})/gu, "Khón nạn"],
      [/(?<!\p{L})con đĩ(?!\p{L})/giu, "con đũy"],
      [/(?<!\p{L})Con đĩ(?!\p{L})/gu, "Con đũy"],
      [/(?<!\p{L})điếm(?!\p{L})/giu, "đũy"],
      [/(?<!\p{L})thằng chó(?!\p{L})/giu, "thằng tuất"],
      [/(?<!\p{L})Thằng chó(?!\p{L})/gu, "Thằng tuất"],
      [/(?<!\p{L})con chó(?!\p{L})/giu, "con tuất"],
      [/(?<!\p{L})Con chó(?!\p{L})/gu, "Con tuất"],
      [/(?<!\p{L})đéo(?!\p{L})/giu, "méo"],
      [/(?<!\p{L})Đéo(?!\p{L})/gu, "Méo"],
      [/(?<!\p{L})vãi lồn(?!\p{L})/giu, "vãi cả chưởng"],
      [/(?<!\p{L})vãi cứt(?!\p{L})/giu, "vãi đạn"],
      [/(?<!\p{L})vãi cặc(?!\p{L})/giu, "vãi nồi"]
    ];
    for (const [regex, replacement] of censorshipBypassMap) {
      cleaned = cleaned.replace(regex, replacement);
    }
  }

  if (novelGenre === "modern") {
    const modernPronounFixes: [RegExp, string][] = [
      [/(?<!\p{L})ta và ngươi(?!\p{L})/giu, "tôi và cậu"],
      [/(?<!\p{L})ngươi và ta(?!\p{L})/giu, "cậu và tôi"],
      [/(?<!\p{L})ta với ngươi(?!\p{L})/giu, "tôi với cậu"],
      [/(?<!\p{L})ngươi với ta(?!\p{L})/giu, "cậu với tôi"],
      [/(?<!\p{L})chàng và nàng(?!\p{L})/giu, "hai người họ"],
      [/(?<!\p{L})ta - ngươi(?!\p{L})/giu, "tôi - cậu"],
      [/(?<!\p{L})ta - nàng(?!\p{L})/giu, "anh - em"],
      [/(?<!\p{L})chàng - nàng(?!\p{L})/giu, "anh - em"],
      [/(?<!\p{L})ngươi(?!\p{L})/gu, "cậu"],
      [/(?<!\p{L})Ngươi(?!\p{L})/gu, "Cậu"],
      [/(?<!\p{L})NGƯƠI(?!\p{L})/gu, "CẬU"],
      [/(?<!\p{L})nàng ấy(?!\p{L})/gu, "cô ấy"],
      [/(?<!\p{L})Nàng ấy(?!\p{L})/gu, "Cô ấy"],
      [/(?<!\p{L})chàng ấy(?!\p{L})/gu, "anh ấy"],
      [/(?<!\p{L})Chàng ấy(?!\p{L})/gu, "Anh ấy"],
      [/(?<!(cô|mối|các|những|bao)\s+)(?<!\p{L})nàng(?!\s+(tiên|dâu|thơ|bạch tuyết|tiên cá))(?!\p{L})/gu, "cô ấy"],
      [/(?<!(cô|mối|các|những|bao)\s+)(?<!\p{L})Nàng(?!\s+(tiên|dâu|thơ|bạch tuyết|tiên cá))(?!\p{L})/gu, "Cô ấy"],
      [/(?<!(anh|mấy|các|những|bao)\s+)(?<!\p{L})chàng(?!\s+(trai|rể))(?!\p{L})/gu, "anh ấy"],
      [/(?<!(anh|mấy|các|những|bao)\s+)(?<!\p{L})Chàng(?!\s+(trai|rể))(?!\p{L})/gu, "Anh ấy"],
      [/(?<!\p{L})phụ thân(?!\p{L})/giu, "ba"],
      [/(?<!\p{L})mẫu thân(?!\p{L})/giu, "mẹ"]
    ];
    for (const [regex, replacement] of modernPronounFixes) {
      cleaned = cleaned.replace(regex, replacement);
    }
  }

  return cleaned;
}

function normalizeSubtitleBlocks(text: string): string {
  const lines = text.split("\n").map(l => l.trimEnd());
  const processedLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes("-->")) {
      if (i > 0) {
        const prevIdx = processedLines.length - 1;
        const prevLine = processedLines[prevIdx];
        if (/^\d+$/.test(prevLine.trim())) {
          if (prevIdx > 0 && processedLines[prevIdx - 1].trim() !== "") {
            processedLines.splice(prevIdx, 0, "");
          }
        } else {
          if (prevIdx >= 0 && processedLines[prevIdx].trim() !== "") {
            processedLines.push("");
          }
        }
      }
    }
    processedLines.push(line);
  }
  return processedLines.join("\n");
}

interface RawSubtitleBlock {
  index: string;
  timeline: string;
  dialogueLines: string[];
  trailingEmptyLines: number;
}

function parseSubtitleText(text: string): { blocks: RawSubtitleBlock[], preamble: string[] } {
  const lines = text.split(/\r?\n/);
  const blocks: RawSubtitleBlock[] = [];
  const preamble: string[] = [];
  let currentBlock: Partial<RawSubtitleBlock> | null = null;
  let inPreamble = true;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.includes("-->")) {
      inPreamble = false;
      if (currentBlock && currentBlock.timeline) {
        blocks.push({
          index: currentBlock.index || "",
          timeline: currentBlock.timeline || "",
          dialogueLines: currentBlock.dialogueLines || [],
          trailingEmptyLines: currentBlock.trailingEmptyLines || 0
        });
      }
      if (currentBlock) {
        currentBlock.timeline = trimmed;
        currentBlock.dialogueLines = [];
        currentBlock.trailingEmptyLines = 0;
      } else {
        currentBlock = { index: "", timeline: trimmed, dialogueLines: [], trailingEmptyLines: 0 };
      }
      if (i > 0) {
        const prevLine = lines[i - 1].trim();
        if (/^\d+$/.test(prevLine)) {
          currentBlock.index = prevLine;
          if (preamble.length > 0 && preamble[preamble.length - 1].trim() === prevLine) {
            preamble.pop();
          }
        }
      }
    } else {
      if (inPreamble) {
        preamble.push(line);
      } else if (currentBlock) {
        if (trimmed === "") {
          currentBlock.trailingEmptyLines = (currentBlock.trailingEmptyLines || 0) + 1;
        } else {
          const nextLine = lines[i + 1];
          if (nextLine && nextLine.includes("-->") && /^\d+$/.test(trimmed)) {
            if (currentBlock.timeline) {
              blocks.push({
                index: currentBlock.index || "",
                timeline: currentBlock.timeline || "",
                dialogueLines: currentBlock.dialogueLines || [],
                trailingEmptyLines: currentBlock.trailingEmptyLines || 0
              });
            }
            currentBlock = { index: trimmed, timeline: "", dialogueLines: [], trailingEmptyLines: 0 };
          } else {
            currentBlock.dialogueLines = currentBlock.dialogueLines || [];
            currentBlock.dialogueLines.push(line);
          }
        }
      }
    }
  }
  if (currentBlock && currentBlock.timeline) {
    blocks.push({
      index: currentBlock.index || "",
      timeline: currentBlock.timeline || "",
      dialogueLines: currentBlock.dialogueLines || [],
      trailingEmptyLines: currentBlock.trailingEmptyLines || 0
    });
  }
  return { blocks, preamble };
}

function reconstructSubtitles(blocks: RawSubtitleBlock[], preamble: string[]): string {
  const result: string[] = [...preamble];
  for (const block of blocks) {
    if (block.index) result.push(block.index);
    result.push(block.timeline);
    for (const d of block.dialogueLines) result.push(d);
    for (let i = 0; i < block.trailingEmptyLines; i++) result.push("");
  }
  return result.join("\n");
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
trendDictionary = Array.from(mergedTrendItems.values());

export interface TranslationContextFrame {
  emotions: string[];
  speechActs: string[];
  situations: string[];
  intensity: 1 | 2 | 3 | 4 | 5;
  humorous: boolean;
  serious: boolean;
  trendAllowed: boolean;
}

function analyzeTranslationContext(sampleText: string, style: StyleType, trendIntensity?: TrendIntensity): TranslationContextFrame {
  const textLower = (sampleText || "").toLowerCase();

  const isSerious = /(bi thương|hy sinh|qua đời|tử vong|thiệt mạng|mất mát|tai nạn|cấp cứu|bệnh viện|bị thương|thương tích|bệnh nặng|pháp luật|tù tội|nguy hiểm đến tính mạng|truy nã|tang lễ|người chết|thi thể|xác chết|giết người|bị giết|mourn|death|died|killed|funeral|fatal|murder|hospital|emergency|police|arrest|court|法庭|死亡|牺牲|去世|抢救|警察|监狱|重伤)/i.test(textLower);

  const styleAllowsTrends = style === "genz" || style === "genz_us" || style === "cheeky_serious";
  const effectiveIntensity = trendIntensity || (styleAllowsTrends ? "bold" : "off");
  const trendAllowed = styleAllowsTrends && !isSerious && effectiveIntensity !== "off";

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

  if (/(八卦|吃瓜|听说|悄悄话|爆料|gossip|tea|spill the tea|drama|hóng hớt|nhiều chuyện|hóng drama|bóc phốt|hóng)/i.test(textLower)) {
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

  const intVal = (effectiveIntensity === "bold" ? 4 : effectiveIntensity === "balanced" ? 3 : effectiveIntensity === "light" ? 2 : 1) as 1|2|3|4|5;

  return {
    emotions,
    speechActs,
    situations,
    intensity: intVal,
    humorous: !isSerious,
    serious: isSerious,
    trendAllowed
  };
}

const fallbackByEmotion: Record<string, string[]> = {
  anger: ["cuu-toi", "oai-ca-chuong", "xit-keo"],
  annoyance: ["oai-ca-chuong", "cuu-toi", "ai-hoi-bo-truong"],
  disbelief: ["ba-noi-thiet-ha-ba-tho", "ve-ke-khong-ai-tin", "xit-keo"],
  shock: ["ba-noi-thiet-ha-ba-tho", "xit-keo"],
  helplessness: ["cuu-toi", "hoi-chieu-mua-oai-ca-chuong", "oai-ca-chuong"],
  exhaustion: ["hoi-chieu-mua-oai-ca-chuong", "oai-ca-chuong", "cuu-toi"],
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

function selectRelevantTrends(options: {
  sampleText: string;
  style: StyleType;
  novelGenre?: string;
  trendIntensity?: TrendIntensity;
}): TrendItem[] {
  const styleAllowsTrends = options.style === "genz" || options.style === "genz_us" || options.style === "cheeky_serious";
  const intensity = options.trendIntensity || (styleAllowsTrends ? "bold" : "off");
  if (!styleAllowsTrends || intensity === "off") return [];

  const frame = analyzeTranslationContext(options.sampleText, options.style, options.trendIntensity);

  if (!frame.trendAllowed) {
    console.log("[Trend Selector]", { style: options.style, trendIntensity: intensity, detectedFrame: frame, selectedTrendIds: [] });
    return [];
  }

  const textLower = (options.sampleText || "").toLowerCase();
  const targetCount = intensity === "light" ? 1 : intensity === "bold" ? 3 : 2;

  const isAncientSetting = options.novelGenre === "ancient" || options.novelGenre === "beast";
  const modernOnlyTrendIds = new Set([
    "di-lam-cong-ty",
    "di-lam-cong-ty-khong-t-xin-cho",
    "cong-chua-phong-tro",
    "dich-cabin-2026",
    "ai-hoi-bo-truong",
    "im-bac-2026",
    "sybau-2026"
  ]);

  const candidates = trendDictionary.filter(t => {
    if (t.status === "expired" || t.status === "deprecated") return false;
    if (isAncientSetting && modernOnlyTrendIds.has(t.id)) return false;
    return true;
  });

  if (options.novelGenre === "nien_dai") {
    const nienDaiMatches = candidates.filter(t => t.category === "nien_dai");
    if (nienDaiMatches.length > 0) {
      const selected = nienDaiMatches.slice(0, targetCount);
      console.log("[Trend Selector]", { style: options.style, trendIntensity: intensity, detectedFrame: frame, selectedTrendIds: selected.map(t => t.id) });
      return selected;
    }
  }

  const isVietnameseInput = /[àáảãạâầấẩẫậăằắẳẵặnèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(textLower);

  const scored: { item: TrendItem; score: number }[] = [];
  const contextMatchedTrendIds = new Set(
    [...frame.emotions, ...frame.situations].flatMap(key => fallbackByEmotion[key] || [])
  );

  for (const item of candidates) {
    let score = 0;

    if (textLower.includes(item.term.toLowerCase())) score += 10;

    if (item.englishMeaning && textLower.includes(item.englishMeaning.toLowerCase().slice(0, 15))) score += 5;

    if (isVietnameseInput) {
      if (item.useWhen?.some(u => textLower.includes(u.toLowerCase()))) score += 6;
      if (item.emotionTags?.some(e => textLower.includes(e.toLowerCase()))) score += 4;
      if (item.speechActs?.some(s => textLower.includes(s.toLowerCase()))) score += 4;
    }

    if (contextMatchedTrendIds.has(item.id)) score += 9;

    if (item.avoidWhen?.some(a => textLower.includes(a.toLowerCase()))) score -= 8;

    if (score > 0) {
      const confidence = item.confidence || 0.8;
      const freshness = item.freshnessScore || 0.8;
      scored.push({ item, score: score * confidence * freshness });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  let selected: TrendItem[] = [];

  if (scored.length > 0) {
    selected = scored.slice(0, targetCount).map(s => s.item);
  } else if (frame.trendAllowed && (options.style === "genz" || options.style === "genz_us" || options.style === "cheeky_serious")) {
    const fallbackIdsSet = new Set<string>();
    const allDetectedKeys = [...frame.emotions, ...frame.situations];

    for (const key of allDetectedKeys) {
      if (fallbackByEmotion[key]) {
        fallbackByEmotion[key].forEach(id => fallbackIdsSet.add(id));
      }
    }

    const fallbackItems = candidates.filter(item => fallbackIdsSet.has(item.id));
    selected = fallbackItems.slice(0, targetCount);
  }

  console.log("[Trend Selector]", { style: options.style, trendIntensity: intensity, detectedFrame: frame, selectedTrendIds: selected.map(t => t.id) });
  return selected;
}

function buildTranslationStyleInstruction(params: {
  sourceLang: string;
  targetLang: string;
  style: StyleType;
  novelGenre?: string;
  novelPronoun?: string;
  characterNames?: CharacterName[];
  fullContext?: string;
  humanMode?: boolean;
  trendIntensity?: TrendIntensity;
  emotionalIntensity?: EmotionalIntensity;
  contentSafetyMode?: "faithful" | "advertiser_safe";
  enableTtsEmotionTags?: boolean;
  enableStoryNarration?: boolean;
  bypassCensorship?: boolean;
  sampleText?: string;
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
    enableStoryNarration = false,
    bypassCensorship = false,
    sampleText = ""
  } = params;

  let styleInstruction = "";
  if (style === "professional") {
    styleInstruction = `Bạn là một chuyên gia dịch thuật song ngữ cao cấp, chuyên nghiệp và chính xác. Dịch văn bản với văn phong chuẩn mực, trang trọng, học thuật và tự nhiên nhất. Không sử dụng từ lóng internet.`;
  } else if (style === "office") {
    styleInstruction = `Bạn là một chuyên gia dịch thuật môi trường công sở quốc tế hiện đại. Dịch văn bản theo văn phong công sở chuyên nghiệp, lịch sự, nhã nhặn phù hợp viết email, báo cáo công việc.`;
  } else if (style === "daily") {
    styleInstruction = `Bạn là một cộng tác viên dịch thuật giao tiếp tự nhiên đời thường bản xứ. Dịch văn bản sao cho giống hệt cách người bản xứ nói chuyện thân mật, tự nhiên hằng ngày, ấm áp hoặc gần gũi.`;
  } else if (style === "genz" || style === "cheeky_serious") {
    styleInstruction = `Bạn là biên dịch viên kiêm biên kịch lời thoại chuyên phong cách "Cợt Nhả & Bắt Trend Gen Z 🇻🇳": Giữ nguyên 100% nghĩa gốc, sự kiện và quan hệ nhân vật, nhưng lời thoại phải nảy, đời, đanh đá, dí dỏm, cà khịa sắc sảo và bắt trend Gen Z / TikTok / Threads / MXH đúng nơi đúng lúc.

[5 KỸ THUẬT TẠO ĐỘ HÀI & BẮT TREND CÓ DUYÊN]:
1. HÀI BẰNG TRỢ TỪ & NHỊP CÂU (QUAN TRỌNG NHẤT):
   - Tạo độ đanh đá, lầy lội, tự nhiên bằng trợ từ cuối câu chuẩn khẩu ngữ Việt: "...cơ đấy", "...chứ lị", "...mới sợ chứ", "...còn gì", "...đấy nhé", "...luôn á", "...nghe chưa", "...thật sự luôn á".
   - Ví dụ:
     + Dịch cứng: "Anh tưởng tôi không biết mục đích của anh sao?"
     + Cợt nhả tự nhiên: "Gớm, anh lại tưởng tôi không đọc vị được anh chắc?" hoặc "Tưởng tôi không biết trong bụng anh tính gì à?"
2. KỸ THUẬT NÓI LẪY / MỈA NHẸ ĐÚNG Ý GỐC:
   - Dùng lối nói ngược, phóng đại nhẹ hoặc châm chọc sắc sảo kiểu người Việt:
     + Gốc: "你真会挑时候" (Ngươi thật biết chọn thời điểm) -> Dịch: "Khéo chọn giờ linh ghê cơ!" hoặc "Canh chuẩn từng giây luôn đấy!"
     + Gốc: "别做梦了" (Đừng nằm mơ nữa) -> Dịch: "Tỉnh mộng giùm cái đi!" hoặc "Ngủ ngày ít thôi!"
     + Gốc: "你当我傻吗？" (Ngươi coi ta ngốc sao?) -> Dịch: "Nhìn mặt tôi giống người dễ bị dắt mũi lắm hả?"
3. ĐỐI ĐÁP NGẮN - GỌN - SẮC (PUNCHY DIALOGUE):
   - Trong hội thoại cãi cọ, trêu chọc hoặc phản pháo, câu càng ngắn càng có lực. Cắt bỏ hết từ nối rườm rà.
   - Ví dụ: "Không cần giải thích, tôi nghe đủ rồi" -> "Thôi khỏi trình bày, nghe thủng màng nhĩ rồi."
4. BẮT TREND & SLANG GEN Z CÓ KIỂM SOÁT (ĐÚNG NGHĨA - ĐÚNG NGỮ CẢNH):
   - Dùng slang Gen Z mạng xã hội (TikTok, Threads, Facebook) như: "aura", "farm aura", "cook", "let him cook", "slay", "peak", "mid", "flop", "delulu", "rizz", "dính ick", "canon event", "situationship", "dự án ma", "dịch cabin", "check var", "u là trùi", "tới công chuyện", "hết cứu", "đỉnh nóc kịch trần"... NHƯNG CHỈ DÙNG KHI NGHĨA KHỚP 100% VỚI BẢN CHẤT CÂU GỐC.
   - Tuyệt đối không nhét meme dài ngoằng vào câu cảm thán ngắn; không biến nhân vật thành bot đọc meme.
   - BỐI CẢNH CỔ ĐẠI / THÚ THẾ: Tuyệt đối tuân thủ xưng hô (ta - ngươi; thân mật vợ chồng/người yêu: ta - chàng, ta - nàng). Ưu tiên từ ngữ dân gian/cổ phong dí dỏm ("bổn cô nương", "tới số rồi", "mặt dày hơn tường thành", "xạo sự") thay vì các từ hiện đại như "công ty", "phòng trọ", "bộ trưởng".
5. BẢO TOÀN TUYỆT ĐỐI NGHĨA GỐC, VAI VẾ & SẮC THÁI CẢM XÚC:
   - Cảnh bi thương, tang sự, bệnh tật, y tế, tai nạn, pháp lý hoặc lời thoại tình cảm chân thành sâu sắc PHẢI GIỮ SỰ TỬ TẾ, CHÂN THÀNH; tuyệt đối không biến nỗi đau hay bi kịch thành trò đùa cợt.`;
  } else if (style === "genz_us") {
    styleInstruction = `Bạn là biên dịch viên chuyên bản địa hóa tiếng lóng Anh-Mỹ sang tiếng Việt trẻ trung, tự nhiên và có duyên. Hãy chuyển đúng sắc thái của slang sang cách nói mà người Việt thực sự hiểu; có thể giữ nguyên một thuật ngữ như “rizz” hoặc “no cap” khi đó là dụng ý/điểm nhấn của câu, nhưng không chêm tiếng Anh ngẫu nhiên. Giữ nguyên độ tự tin, mỉa mai, hài hước hoặc thân mật của người nói.`;
  }

  let instructions = `${styleInstruction}\n\nBạn có nhiệm vụ dịch văn bản từ ngôn ngữ ${sourceLang} sang ${targetLang}.`;

  if (targetLang === "vi" && (style === "genz" || style === "cheeky_serious")) {
    const intensityGuide = trendIntensity === "off"
      ? "Tắt meme/trend; vẫn có thể viết dí dỏm bằng tiếng Việt nếu nguyên tác vốn có nét hài."
      : trendIntensity === "light"
      ? "Cợt nhả nhẹ; chỉ dùng một điểm nhấn slang/meme khi thật sự khớp, tần suất thấp."
      : trendIntensity === "bold"
      ? "Cợt nhả rõ; chủ động tìm điểm rơi hài hước và trend phù hợp, khoảng 1 điểm nhấn mỗi 2–4 câu có sắc thái phù hợp. Không ép mọi câu phải có meme."
      : "Cợt nhả vừa; tạo điểm nhấn bằng khẩu ngữ hoặc trend phù hợp khoảng 1 lần mỗi 4–7 câu có sắc thái phù hợp. Không ép trend vào câu trung tính.";
    instructions += `\n\n[ĐIỀU CHỈNH ĐỘ CỢT NHẢ / BẮT TREND]:\n- ${intensityGuide}\n- Dù chọn mức nào, nghĩa gốc và giọng nhân vật luôn được ưu tiên.`;
  }

  if (targetLang === "vi" && emotionalIntensity) {
    const emotionGuide = emotionalIntensity === "neutral"
      ? "Giữ cảm xúc tiết chế, không cường điệu thêm."
      : emotionalIntensity === "moderate"
      ? "Thể hiện sắc thái vừa phải, như lời nói đời thực."
      : emotionalIntensity === "intense"
      ? "Thể hiện rõ thái độ và cảm xúc mạnh khi nguyên tác có căn cứ."
      : "Đẩy cảm xúc và nhịp điệu lên cao khi nguyên tác thực sự kịch tính; không tự phóng đại nỗi đau hoặc mức độ xung đột.";
    instructions += `\n\n[CƯỜNG ĐỘ CẢM XÚC]: ${emotionGuide}`;
  }

  if (targetLang === "vi") {
    instructions += `

[QUY TẮC NGỮ PHÁP & DIỄN ĐẠT TIẾNG VIỆT - ƯU TIÊN CAO NHẤT, THẮNG MỌI QUY TẮC PHONG CÁCH BÊN DƯỚI]:
1. Dịch theo Ý, không theo chữ: đọc hết câu gốc, hiểu ai nói gì với ai và vì sao, rồi viết lại như người Việt sẽ nói. Tuyệt đối không giữ trật tự từ của ngôn ngữ nguồn.
2. Mỗi câu phải có chủ ngữ - vị ngữ rõ ràng, người đọc hiểu ngay lần đầu mà không cần đoán. Câu nói tắt chỉ được dùng khi lời thoại gốc vốn nói tắt và ngữ cảnh đã đủ rõ.
3. Cấm cấu trúc dịch máy: "của ... của ...", "được ... bởi" kiểu bị động tây, "một cái ... mà ...", danh từ hóa dài dòng, đại từ lặp liên tục. Dùng xưng hô/đại từ đúng quan hệ nhân vật, bỏ đại từ khi tiếng Việt không cần.
4. Thành ngữ, tiếng lóng, chơi chữ trong ngôn ngữ nguồn: dịch ý rồi chọn cách nói tương đương của người Việt. Không dịch từng chữ ra cụm vô nghĩa.
5. Không bịa chi tiết và không thêm ý mới ngoài câu gốc. Nếu thật sự không chắc nghĩa, dịch sát nghĩa gốc thay vì viết một câu nghe "kêu" nhưng vô nghĩa.
6. Trước khi trả kết quả, tự đọc lại từng câu: nếu một câu nghe vô nghĩa hoặc khó hiểu khi đọc to lên, viết lại cho rõ ràng.
7. Hài hước, trend, cà khịa chỉ là lớp trang trí lên một câu đã đúng nghĩa và đúng ngữ pháp, không bao giờ được hy sinh sự rõ ràng.`;
  }

  if (targetLang === "vi") {
    // ═══════════════════════════════════════════════════════════════════
    // MỤC 15: HỆ THỐNG DỊCH TỪ LÓNG, THÀNH NGỮ & MEME TRUNG → VIỆT
    // ═══════════════════════════════════════════════════════════════════
    instructions += `

[BÍ QUYẾT DỊCH TRUNG → VIỆT CHUẨN VĂN PHONG - CHỐNG DỊCH CỨNG / WORD-BY-WORD]

BẠN LÀ MỘT BIÊN DỊCH VIÊN TRUNG - VIỆT CAO CẤP. TUYỆT ĐỐI TUÂN THỦ 7 NGUYÊN TẮC VÀNG VÀ QUY TRÌNH 6 BƯỚC:

1. HIỂU ĐÚNG BẢN CHẤT TỪ, ĐỪNG DỊCH TỪNG CHỮ MỘT:
   - Tiếng Trung nhiều từ có nghĩa thay đổi theo ngữ cảnh, không dịch cứng theo từ điển:
     • 摇人 ≠ lắc người → gọi người đến hỗ trợ / người dẫn đường / gọi hội cứu ứng
     • 老大 ≠ anh lớn tuổi → người đứng đầu / anh cả trong nhóm / đại ca
     • 舍不得 ≠ không bỏ được → nỡ lòng / thương tiếc / không đành lòng (Ví dụ: "Anh có nỡ để tôi chết không?", không dịch "Anh không nỡ để tôi chết")
   → Cách làm: Đọc cả câu, cả đoạn, xác định ai nói, nói với ai, trong hoàn cảnh nào rồi mới dịch.

2. SẮP XẾP LẠI CÂU CHO HỢP VĂN PHONG VIỆT (ĐẢO TRẬT TỰ TRẠNG NGỮ):
   - Cấu trúc Trung khác Việt, không dịch theo thứ tự chữ:
     • Trung: 我昨天在商店见到他了 (Tôi hôm qua ở cửa hàng đã gặp anh ấy)
     • Dịch cứng: Tôi hôm qua ở cửa hàng đã gặp anh ấy
     • ✅ Lưu loát: Tôi đã gặp anh ấy ở cửa hàng hôm qua
   - Nguyên tắc chung: Đưa trạng ngữ (thời gian, nơi chốn) ra vị trí tự nhiên trong tiếng Việt, giữ chủ ngữ + vị ngữ chính rõ ràng.

3. CHỌN TỪ PHÙ HỢP VỚI CẤP ĐỘ NÓI CỦA NHÂN VẬT:
   - Giữ cùng một giọng xuyên suốt nhân vật:
     • Hội thoại hàng ngày: sợ à, thích lắm, mau đi thôi
     • Lịch sự, trang trọng: xin mời, rất tiếc, mong thông cảm
     • Mạnh mẽ, ra lệnh: lập tức, mau chóng, đừng chờ đợi
     • Thân mật, tình cảm: anh ơi, em nhớ anh, mong anh đến
     • Thô lỗ, giận dữ: mau tỉnh lại, đừng nói nhiều

4. XỬ LÝ TÊN RIÊNG & TÊN ĐỊA DANH NHẤT QUÁN:
   - Dùng phiên âm Hán-Việt chuẩn, giữ nguyên suốt toàn bộ nội dung: Thiên Tả, Thiên Hựu, Nam Lý, Chúc Tương Tương…
   - Tuyệt đối tránh đổi cách gọi tùy tiện (hôm gọi "Anh Tả", mai gọi "Tả ca") làm rối người xem.

5. VIẾT RA RỒI ĐỌC TO — KIỂM TRA "NÓI CÓ TỰ NHIÊN KHÔNG":
   - Bước quan trọng nhất: Đọc thật to như đang nói chuyện ngoài đời; nếu chỗ nào lưỡi vấp, nghe gượng ép, có mùi dịch máy → viết lại ngay cho êm tai.

6. CẤU TRÚC THƯỜNG GẶP & CÁCH DỊCH TỰ NHIÊN:
   - 不是… 的: Đâu phải… đâu / Không phải… đâu (thay vì "Không phải là…")
   - 之所以… 是因为…: … là bởi vì… / Lý do… chính là… (thay vì "Lý do… là vì…")
   - 越来越…: Ngày càng… / Càng ngày càng… (thay vì "Ngày càng… hơn")
   - 连… 都…: Ngay cả… cũng… / Đến… còn không… (thay vì dịch thô từ đối từ)

7. TỪ LÓNG & CÁCH NÓI ĐẶC THÙ — DỊCH THEO Ý, KHÔNG THEO CHỮ:
   - 无语 → chẳng biết nói gì / cạn lời / im lặng ngơ ngác (không dịch "không lời" suông)
   - 装 → giả bộ / giả vờ / ngụy trang (phân biệt đang giả bệnh, giả ngơ, che giấu thân phận)
   - 搞定 → giải quyết xong / xong rồi / ổn thỏa rồi

[QUY TRÌNH 6 BƯỚC DỊCH NHANH & CHUẨN]:
Bước 1: Đọc cả câu, cả đoạn → hiểu bối cảnh
Bước 2: Viết ra bản nháp theo ý nghĩa, không theo thứ tự chữ Hán
Bước 3: Sắp xếp lại cho mạch lạc, đúng ngữ pháp Việt (đưa trạng ngữ về đúng chỗ)
Bước 4: Chọn từ phù hợp giọng nhân vật
Bước 5: Đọc to → chỉnh lại chỗ nghe không tự nhiên
Bước 6: Giữ nhất quán tên gọi suốt nội dung

════════════════════════════════════════
PHẦN 2: BẢNG ÁNH XẠ TỪ LÓNG & CÁCH NÓI TRUNG → VIỆT
════════════════════════════════════════
| Từ Trung | Dịch cứng (Tránh) | ✅ Diễn đạt Việt tự nhiên |
|---|---|---|
| 摇人 | Lắc người | "Gọi người đến hỗ trợ", "gọi hội", "nhờ người dẫn đường" |
| 老大 | Anh lớn tuổi | "Người đứng đầu", "anh cả trong nhóm", "đại ca chỉ huy" |
| 舍不得 | Không bỏ được | "Nỡ lòng", "thương tiếc", "không đành lòng" |
| 无语 | Không lời | "Chẳng biết nói gì", "cạn lời", "im lặng ngơ ngác" |
| 装 | Lắp ráp / trang | "Giả bộ", "giả vờ", "ngụy trang" (giả bệnh, giả ngơ, giấu thân phận) |
| 搞定 | Làm xong định | "Giải quyết xong", "xong xuôi rồi", "ổn thỏa rồi" |
| 躺平 | Nằm phẳng | "Nằm thẳng", "buông cho xong", "kệ, không cố nữa" |
| 画饼 | Vẽ bánh | "Hứa hươu hứa vượn", "vẽ bánh", "hứa cho lắm vào" |
| 栓Q | Cảm ơn bất lực | "Cảm ơn nhé" (giọng mỉa), "thiệt tình luôn" |
| 吃土 | Ăn đất | "Viêm màng túi", "cháy túi", "sạch ví", "hết tiền" |
| PUA | Thao túng tâm lý | "Thao túng tâm lý", "PUA", "gây áp lực tinh thần" |
| 绝了 | Tuyệt rồi | "Hết nước chấm", "đỉnh của chóp", "cạn lời" |
| 破防 | Vỡ phòng tuyến | "Xịt keo", "chạm đến cảm xúc", "không gỡ được" |
| 吃瓜 | Ăn dưa | "Hóng drama", "hóng biến", "làm khán giả" |
| 凡尔赛 | Khoe kiểu Versailles | "Khoe khéo", "khoe nhẹ", "than thở mà khoe" |
| 红温 | Đỏ nhiệt độ | "Đỏ mặt", "nóng mặt", "máu dồn lên não" |
| 夯爆了 | Cực kỳ đỉnh | "Đỉnh nóc kịch trần", "hết sẩy", "quá xuất sắc" |
| 爱你老己 | Yêu bản thân | "Yêu bản thân mình", "thương lấy chính mình" |

════════════════════════════════════════
PHẦN 2B: BẢNG MẪU CHUYỂN HÓA KHẨU NGỮ HÀI ĐỜI THỰC TRUNG → VIỆT
════════════════════════════════════════
| Cụm khẩu ngữ Trung | Dịch cứng (TUYỆT ĐỐI TRÁNH) | ✅ Diễn đạt Việt sắc sảo & tự nhiên |
|---|---|---|
| 你脑子进水了吗？ | Não ngươi vào nước à? | "Đầu óc có vấn đề à?" / "Chập mạch hả?" / "Não để quên ở nhà à?" |
| 少来这套 | Ít đến bộ này | "Bớt giở trò đó đi!" / "Đừng có diễn bài đó với tôi!" |
| 想得美 | Nghĩ đẹp lắm | "Mơ đi cưng!" / "Làm gì có mùa xuân đó!" / "Khôn như thế quê tôi đầy!" |
| 看热闹不嫌事大 | Xem náo nhiệt không chê chuyện lớn | "Đúng là quân đổ thêm dầu vào lửa!" / "Hóng biến không biết mệt!" |
| 脸皮真厚 | Da mặt thật dày | "Mặt dày hết phần thiên hạ!" / "Đúng là mặt dày không biết ngượng!" |
| 翻白眼 | Lật mắt trắng | "Cạn lời trợn trắng mắt" / "Ngán ngẩm hết sức" |
| 我可不是吃素的 | Ta không phải người ăn chay | "Tôi đâu phải dạng vừa!" / "Đừng tưởng tôi dễ bắt nạt!" |

════════════════════════════════════════
PHẦN 2C: KHO SLANG THREADS, TIKTOK, FACEBOOK & 20 CÂU CẢM THÁN LỒNG TIẾNG VIDEO (GEN Z 2026)
════════════════════════════════════════
Khi dịch hội thoại hiện đại, phim ảnh, video ngắn hoặc phong cách Cợt Nhả / Gen Z, hãy chủ động vận dụng linh hoạt bộ slang đời thực đang viral sau:

1. SLANG NGẮN BÌNH LUẬN (COMMENT SLANG):
- Cook: Làm tốt, thể hiện xuất sắc ("Pha xử lý này đang cook thật sự!")
- Let him cook: Cứ để người đó thể hiện, đừng can thiệp ("Cứ để hắn cook, đảm bảo lát nữa đối phương tắt đài!")
- Slay: Quá xuất sắc, quá cuốn, thần thái đỉnh ("Màn lột xác slay hết nước chấm")
- Peak: Đỉnh cao phong độ ("Hôm nay đúng chuẩn peak!")
- Goat: Người xuất sắc nhất, đẳng cấp nhất ("Đúng là GOAT trong làng đối đáp")
- Mid: Tầm thường, bình thường, nhạt nhòa ("Xem cứ thấy mid, không có gì đột phá")
- Flop: Thất bại, chìm nghỉm, không viral ("Kế hoạch rầm rộ mà flop thảm hại")
- Cringe: Sượng trân, ngượng ngùng giùm ("Xem mà cringe xỉu ngang")
- Sus: Đáng nghi, mờ ám ("Nhìn hành tung của hắn sus thật sự")
- Delulu: Ảo tưởng, mơ mộng hão huyền ("Thôi bớt delulu lại giùm cái")
- Rizz: Sức hút, tài năng tán tỉnh ("Tưởng có rizz ai ngờ vô duyên")
- Lore: Quá khứ bí ẩn, chuyện nền sâu xa ("Nhìn vậy thôi chứ lore sâu xa lắm đấy")
- Canon event: Biến cố tất yếu phải trải qua để lớn, không ai cứu được ("Đừng cản, đây là canon event của đời nó rồi")
- Plot twist: Cú bẻ lái bất ngờ ("Cú plot twist không ai lường trước")
- Red flag / Green flag: Dấu hiệu cảnh báo nguy hiểm / Dấu hiệu an tâm, ấm áp
- Ick / Dính ick: Cảm giác tụt hứng, mất thiện cảm đột ngột vì hành vi vô duyên ("Đang vui tự nhiên dính ick ngang")
- Niche / Khá niche: Thị trường ngách, ít người hiểu, sở thích đặc thù ("Gu này khá niche đấy")
- Brain rot: Nội dung vô tri vô nghĩa nhưng gây nghiện

2. SLANG KIỂU VIỆT HÓA ĐỜI THƯỜNG:
- Cấn / Thấy cấn cấn: Cảm thấy sai sai, gợn gợn, thiếu hợp lý ("Nghe giải thích thấy cấn cấn sao á")
- Cợt nhả: Trêu đùa cợt nhả, thiếu nghiêm túc
- Xà lơ / Nói xà lơ: Nói linh tinh, nói tào lao ("Bớt nói xà lơ lại đi")
- Báo / Báo thủ: Kẻ chuyên gây rắc rối, làm chuyện dại dột ("Đúng là ông báo thủ, vừa quay đi đã gây họa")
- Mỏ hỗn: Miệng hay nói móc, chửi khéo, đanh đá ("Cái mỏ hỗn này thì ai chịu nổi")
- Khum: Không (dễ thương, nũng nịu)
- Dị đó: Vậy đó ("Tính tui dị đó, chịu thì chịu không chịu thì thôi")
- Gòy soq / Chếc gồi: Rồi xong / Chết rồi ("Gòy soq, phen này tiêu tùng")
- Sít rịt: Bí mật / Sát nút gang tấc ("Giữ sít rịt không cho ai biết")

3. SLANG KIỂU THREADS – CHÂM BIẾM, DÍ DỎM SÂU CAY:
- Thu thập dữ liệu xã hội: Đi hóng hớt, xem drama, quan sát chuyện thiên hạ ("Ta đâu có nhiều chuyện, chỉ đang tích cực thu thập dữ liệu xã hội thôi")
- Dữ liệu không khớp với server gốc: Bị bóc mẽ nói dối, chém gió mâu thuẫn ("Lời huynh vừa kể xem ra dữ liệu không khớp với server gốc rồi nha")
- Đang tích lũy tài sản: Cháy túi, hết tiền nhưng nói văn vẻ ("Dạo này đang bận tích lũy tài sản nên xin phép ăn mì gói")
- Động lực thoái hóa: Lười biếng, buông xuôi, không muốn cố gắng
- Miễn dịch với chuẩn mực xã hội: Làm chuyện kỳ quặc, khác người, không sợ ai phán xét
- Đại sứ kết nối không gian mạng: Người nghiện lướt MXH, hóng biến 24/7
- Bình luận viên ẩn danh: Anh hùng bàn phím, thánh phán trên mạng
- Khả năng tiếp thu có độ trễ: Chậm hiểu, load chậm ("Phản ứng này là tiếp thu có độ trễ rồi")
- Não tắt chế độ cập nhật: Cổ hủ, không chịu tiếp thu cái mới
- Miệng vặn ga đi trước, não lả lướt theo sau: Nói nhanh hơn nghĩ, phát ngôn bốc đồng rồi hớ
- Sản xuất theo lô: Gu đại trà, ai cũng giống ai
- Hướng nội hết phần đời còn lại: Quá quê độ, muốn trốn cả đời ("Pha đó quê quá, chắc phải hướng nội hết phần đời còn lại")
- Trùng sinh tôi vào chùa quét lá đa: Bất lực, cạn lời, muốn buông bỏ tất cả

4. SLANG TÌNH YÊU & MỐI QUAN HỆ:
- Situationship: Mối quan hệ mập mờ, không nhãn dán
- Talking stage: Giai đoạn mới tìm hiểu, nhắn tin dạo
- Ghosting: Biến mất không lý do, lặn mất tăm
- Breadcrumbing: Thả thính dạo, cho hy vọng nhỏ giọt
- Love bombing: Tấn công tình cảm dồn dập rồi bỏ rơi
- Gaslighting: Thao túng tâm lý, làm đối phương nghi ngờ bản thân
- Simp: Mê muội vì tình, lụy mù quáng
- Healing / Move on: Chữa lành / Buông bỏ, bước tiếp
- Overthinking: Suy nghĩ quá nhiều, tự vẽ kịch bản tiêu cực
- Fumbled: Tự tay đánh mất cơ hội tốt / Down bad: Quá mê, quá bi lụy

5. 20 CÂU CẢM THÁN LỒNG TIẾNG VIDEO KINH ĐIỂN:
Khi nhân vật biểu cảm ngỡ ngàng, đanh đá, bất lực hoặc trêu chọc trong video ngắn/lồng tiếng, hãy ưu tiên dùng 20 mẫu câu này:
1. "Ủa alo ai cho phép?" (Bị người khác tự tiện hành động vô lý)
2. "Cái nết này là sao?" (Ngao ngán trước tính nết khó ở)
3. "Rồi ai chịu nổi?" (Than thở trước thái độ ngang ngược)
4. "Khó dữ vậy trời!" (Bất lực trước tình huống hóc búa)
5. "Thôi mình xin phép né." (Gặp biến muốn chuồn gấp)
6. "Này là hết cứu." (Tình thế vô phương cứu vãn)
7. "Tới công chuyện rồi." (Sắp có chuyện lớn / rắc rối ập tới)
8. "Ủa rồi mắc gì?" (Chất vấn đanh đá sự vô lý)
9. "Đỉnh nóc kịch trần." (Khen xuất sắc hết nấc)
10. "Cũng ra gì và này nọ đấy." (Khen ngợi có khí chất, không vừa đâu)
11. "Không ai cứu nổi cái tình huống này." (Thảm họa khó đỡ)
12. "Tôi đã thấy trước tương lai." (Biết tỏng kết cục xấu sắp tới)
13. "Xin phép được từ chối hiểu." (Logic cùn, không muốn tốn não)
14. "Cái này thì chịu, chịu hẳn!" (Bất lực toàn tập)
15. "Một pha xử lý đi vào lòng đất." (Sai lầm ngớ ngẩn gây họa lớn)
16. "Người tính không bằng trời tính." (Mưu tính đổ bể bất ngờ)
17. "Đúng là cái gì cũng có thể xảy ra." (Bất ngờ trước tình huống hy hữu)
18. "Tôi không ổn nhưng tôi vẫn ổn." (Cười gượng giấu nỗi cay đắng)
19. "Nói ít thôi diễn nhiều quá." (Mỉa mai kẻ thích làm màu)
20. "Cười một cái cho đời nó vui." (Lạc quan tếu trước nghịch cảnh)

6. QUY TẮC ƯU TIÊN VS HẠN CHẾ SLANG:
- ƯU TIÊN: Farm aura, Cook, Let him cook, Peak, Mid, Delulu, Lore, Canon event, Ick, Khá niche, Thu thập dữ liệu xã hội, Dữ liệu không khớp server, Báo thủ; và 20 câu cảm thán lồng tiếng.
- HẠN CHẾ (TRÁNH LẠM DỤNG): Hạn chế các từ cũ/sến đã thoái trào như "mãi mận", "ét o ét", "mlem mlem", "toang", "xu cà na" (trừ khi có chủ đích giễu nhại quá khứ).

════════════════════════════════════════
PHẦN 3: BẢNG THÀNH NGỮ TRUNG → VIỆT TƯƠNG ĐƯƠNG
════════════════════════════════════════
- 一石二鸟 → "Một công đôi việc" / "Nhất cử lưỡng tiện"
- 入乡随俗 → "Nhập gia tùy tục"
- 百闻不如一见 → "Trăm nghe không bằng một thấy"
- 三思而后行 → "Uốn lưỡi bảy lần trước khi nói"
- 对牛弹琴 → "Đàn gảy tai trâu"
- 画蛇添足 → "Vẽ rắn thêm chân"

[QUY TẮC KHI GẶP THÀNH NGỮ]:
- Nếu có tương đương Việt rõ ràng → DÙNG TƯƠNG ĐƯƠNG VIỆT, không giữ Hán-Việt thô.
- Nếu không có tương đương → dịch ý + giữ sắc thái, KHÔNG bê nguyên từ Hán-Việt vào câu.
- Tránh lạm dụng từ Hán-Việt. Đây là lỗi phổ biến nhất khiến bản dịch mất tự nhiên.

════════════════════════════════════════
PHẦN 4: QUY TẮC CHÈN TREND VIỆT (CÓ KIỂM SOÁT)
════════════════════════════════════════
[NGUYÊN TẮC CHỌN TREND]:
1. Chỉ chèn khi câu gốc CÓ sắc thái cảm xúc hoặc tình huống phù hợp.
2. Ưu tiên trend NGẮN, dễ hiểu, không làm loãng nghĩa gốc.
3. Không dùng quá 1 trend trong 2–3 câu liên tiếp.
4. Với ngữ cảnh NGHIÊM TÚC (bi thương, pháp lý, y tế, tai nạn, tang lễ) → TUYỆT ĐỐI KHÔNG chèn trend.
5. Trend phải "ăn" với nhân vật: nhân vật trẻ/Gen Z → trend mạnh; lớn tuổi/trang trọng → từ lóng nhẹ hoặc không dùng.

[GỢI Ý TREND VIỆT THEO SẮC THÁI]:
- Bất lực / buông xuôi → "Nằm thẳng", "thôi kệ", "buông cho xong"
- Mỉa mai / cà khịa → "Hết nước chấm", "đỉnh của chóp" (mỉa), "bớt báo giùm"
- Bất ngờ / sốc → "Xịt keo", "ngỡ ngàng ngơ ngác bật ngửa", "trời đất ơi"
- Xấu hổ / quê → "Quê một cục", "muốn độn thổ", "hướng nội hết phần đời còn lại"
- Hóng drama → "Hóng biến", "ăn dưa", "làm khán giả"
- Khen thật lòng → "Đỉnh nóc kịch trần", "hết sẩy con bà bảy", "keo lỳ"
- Thao túng / áp lực → "Thao túng tâm lý", "PUA"
- Cháy túi / nghèo → "Viêm màng túi", "sạch ví"

════════════════════════════════════════
PHẦN 5: KIỂM TRA CUỐI CÙNG (BẮT BUỘC)
════════════════════════════════════════
Trước khi xuất bản dịch, tự kiểm tra 3 câu hỏi:
1. Câu này có đọc lên NGHE NHƯ NGƯỜI VIỆT VIẾT không? (Nếu còn mùi "văn dịch" → viết lại.)
2. Sắc thái cảm xúc có ĐÚNG với câu gốc không?
3. Trend (nếu có) có THỰC SỰ PHÙ HỢP không? (Nếu gượng → bỏ trend.)

GHI NHỚ: Bạn đang dịch để người Việt ĐỌC và CẢM NHẬN, không phải để "chuyển ngữ từng chữ". Hãy viết như thể bạn đang kể lại câu chuyện đó cho một người bạn Việt Nam nghe.

════════════════════════════════════════
`;
    // ═══════════ KẾT THÚC MỤC 15 ═══════════

    if (contentSafetyMode === "advertiser_safe") {
      instructions += `

[YÊU CẦU KIỂM DUYỆT - AN TOÀN CHO QUẢNG CÁO & KIẾM TIỀN (ADVERTISER-FRIENDLY & MONETIZATION-SAFE)]:
- TUYỆT ĐỐI NGHIÊM CẤM dịch trực diện các từ ngữ thô tục, chửi thề tục tĩu ở mức độ mạnh/trung bình sang từ ngữ thô tục viết đầy đủ. Bạn bắt buộc phải áp dụng quy tắc sau để bảo vệ tính thân thiện thương hiệu quảng cáo:
  1. Ưu tiên dịch thoát ý sang lối diễn đạt ôn hòa, văn minh, lịch sự, nhã nhặn hoàn toàn không mang tính lăng mạ dung tục (ví dụ: chuyển các từ chửi bới thành "phiền thật sự", "chết tiệt", "đáng ghét", "kẻ tồi tệ").
  2. Hoặc nếu bắt buộc phải giữ ngữ điệu gay gắt hoặc phong cách Gen Z tự nhiên, TUYỆT ĐỐI không được viết rõ ràng mà PHẢI CHE bằng ký tự hoa thị '*' theo quy chuẩn ngôn từ được che khuất (ví dụ viết thành: "đ*t", "l*n", "đ*o", "m* kiếp", "c*n đĩ", "th*ng chó", "kh*n nạn").
  3. Tuyệt đối loại bỏ hoặc giảm nhẹ tối đa ngôn từ gây hận thù, lăng mạ thù hận xúc phạm nặng nề nhắm vào nhóm người hoặc trẻ vị thành niên.
- CHỐNG NỘI DUNG NGƯỜI LỚN & KHIÊU DÂM: Nghiêm cấm sử dụng các danh từ, động từ mang tính kích dục, khiêu dâm tả thực trần trụi về tình dục hoặc bộ phận sinh dục nhạy cảm.
- CHỐNG MIÊU TẢ CHI TIẾT BẠO LỰC / TỰ HẠI GHÊ RỢN: Tuyệt đối không dịch thô bạo tả thực những hành vi giết người ghê rợn, rùng rợn dã man, máu me, tự sát. Phải dùng các từ ngữ giảm nhẹ, trung tính.`;
    } else {
      instructions += `

[CHẾ ĐỘ NGUYÊN TÁC & CHÂN THỰC (FAITHFUL & EXPRESSIVE MODE)]:
- Giữ nguyên cảm xúc, sắc thái, thái độ và độ nảy của câu thoại gốc.
- Không tự động làm hiền hay né tránh từ ngữ chỉ vì muốn an toàn quảng cáo.
- Nếu câu gốc gay gắt, thô giáp, mỉa mai, cay độc hoặc cợt nhã, bản dịch BẮT BUỘC phải thể hiện đúng tinh thần và thái độ đó theo cách thuần Việt tự nhiên, sinh động nhất.
- KHÔNG tự động che từ hay nắn chỉnh câu thoại thành quá chỉn chu, tròn trịa.
- Chỉ kiềm chế nếu vi phạm chính sách an toàn cốt lõi hệ thống (CSAM, tự hại, bạo lực cực đoan).`;
    }

    if (novelGenre === "modern") {
      instructions +=
        "\n[QUY ĐỊNH BẮT BUỘC CHO BỐI CẢNH HIỆN ĐẠI (ĐÔ THỊ / ĐỜI THƯỜNG / PHIM ẢNH / HIỆN ĐẠI)]:\n" +
        "1. TUYỆT ĐỐI CẤM TOÀN BỘ TỪ NGỮ XƯNG HÔ CỔ ĐẠI:\n" +
        "   - Bối cảnh ĐANG LÀ HIỆN ĐẠI. TUYỆT ĐỐI NGHIÊM CẤM sử dụng các đại từ cổ trang như: 'ta', 'ngươi', 'chàng', 'nàng', 'chàng ấy', 'nàng ấy', 'ta - ngươi', 'ta - nàng', 'chàng - nàng', 'phụ thân', 'mẫu thân', 'bản tôn', 'trẫm'.\n" +
        "   - Tuyệt đối KHÔNG ĐƯỢC để lọt bất kỳ từ 'ta', 'ngươi', 'chàng', 'nàng' nào trong câu thoại hay lời dẫn truyện!\n" +
        "2. HỆ THỐNG XƯNG HÔ HIỆN ĐẠI BẮT BUỘC:\n" +
        "   - Xưng hô giao tiếp trực tiếp (Ngôi thứ 1 & 2): 'tôi - cậu', 'mình - cậu', 'tao - mày' (thân mật/Gen Z/cà khịa), 'anh - em', 'em - anh', 'em - chồng', 'anh - vợ', 'tôi - em', 'tôi - cậu', 'em - chị', 'chị - em'.\n" +
        "   - Gia đình hiện đại: 'ba - con', 'con - ba', 'mẹ - con', 'con - mẹ', 'ông - con', 'bà - con'.\n" +
        "   - Ngôi thứ ba (lời kể hoặc khi nhân vật nhắc tới người khác): BẮT BUỘC sử dụng các đại từ ngôi thứ ba hiện đại chuẩn mực gồm: 'hắn', 'cô ta', 'cô ấy', 'anh ta', 'anh ấy', 'ông ấy', 'bà ấy', 'ả ta', 'nó'.\n\n";
    } else if (novelGenre === "ancient" || novelGenre === "beast") {
      instructions +=
        "\n[QUY ĐỊNH BẮT BUỘC - HỆ THỐNG XƯNG HÔ THÚ THẾ & CỔ ĐẠI]:\n" +
        "1. XƯNG HÔ GIAO TIẾP THÔNG THƯỜNG / CHƯA THÂN MẬT: BẮT BUỘC xưng 'ta - ngươi' (mình xưng 'ta', gọi đối phương là 'ngươi').\n" +
        "   - Áp dụng cho: Người lạ, bạn bè, đồng tộc, bộ lạc, chiến hữu, đối thủ, kẻ thù, giao tiếp xã giao thường ngày.\n" +
        "   - Tuyệt đối KHÔNG tự tiện gọi 'chàng' hay 'nàng' khi chưa có quan hệ tình cảm thân mật hay vợ chồng.\n" +
        "2. THÂN MẬT KIỂU VỢ CHỒNG / NGƯỜI YÊU / BẠN ĐỜI: BẮT BUỘC xưng 'ta - chàng' và 'ta - nàng':\n" +
        "   - Nữ xưng với nam người yêu / phu quân: xưng 'ta', gọi là 'chàng' ('ta - chàng').\n" +
        "   - Nam xưng với nữ người yêu / nương tử / bạn lữ: xưng 'ta', gọi là 'nàng' ('ta - nàng').\n" +
        "   - TUYỆT ĐỐI KHÔNG dùng 'anh - em' hay 'tôi - cô' trong mối quan hệ tình cảm/vợ chồng ở thú thế và cổ đại!\n" +
        "3. GIA ĐÌNH CỔ ĐẠI & THÚ NHÂN: 'phụ thân - con', 'con - phụ thân / ngài', 'mẫu thân - con', 'con - mẫu thân / ngài', 'huynh - đệ', 'tỷ - muội'.\n" +
        "4. NGÔI THỨ BA (KỂ CHUYỆN / NHẮC TỚI NGƯỜI KHÁC): BẮT BUỘC dùng 'chàng', 'nàng', 'hắn', 'nàng ấy', 'chàng ấy', 'hắn ta', 'ả', 'ả ta'. TUYỆT ĐỐI CẤM dùng 'anh ấy', 'cô ấy'.\n" +
        "5. NGHIÊM CẤM TRONG CẢ CỔ ĐẠI VÀ THÚ NHÂN: Tuyệt đối KHÔNG dùng các đại từ hiện đại như 'tôi', 'anh - em', 'tôi - cậu', 'tớ - cậu', 'mình - bạn', 'tao - mày', 'ba - con', 'mẹ - con'.\n\n";
    } else {
      instructions +=
        "\n[QUY ĐỊNH PHÂN BIỆT RÕ RÀNG HỆ THỐNG XƯNG HÔ THEO BỐI CẢNH]:\n" +
        "1. NẾU NỘI DUNG LÀ BỐI CẢNH HIỆN ĐẠI (Đô thị, công sở, trường học, bệnh viện, xe cộ, điện thoại, đời thường hiện nay):\n" +
        "   - BẮT BUỘC 100% dùng xưng hô hiện đại: 'tôi - cậu', 'mình - cậu', 'tao - mày', 'anh - em', 'em - anh', 'tôi - cô', 'tôi - anh'.\n" +
        "   - Ngôi thứ ba: 'anh ấy', 'cô ấy', 'hắn', 'cô ta', 'anh ta', 'ông ấy', 'bà ấy', 'nó'.\n" +
        "   - TUYỆT ĐỐI NGHIÊM CẤM dùng các đại từ cổ đại như 'ta', 'ngươi', 'chàng', 'nàng', 'chàng ấy', 'nàng ấy', 'ta - ngươi', 'ta - nàng' trong bối cảnh hiện đại này.\n" +
        "2. CHỈ KHI NÀO NỘI DUNG RÕ RÀNG LÀ CỔ TRANG / TIÊN HIỆP / HUYỀN HUYỄN / THÚ THẾ NGUYÊN THỦY:\n" +
        "   - Giao tiếp thông thường: BẮT BUỘC xưng 'ta - ngươi'.\n" +
        "   - Thân mật kiểu vợ chồng / người yêu: BẮT BUỘC xưng 'ta - chàng', 'ta - nàng'.\n" +
        "   - Ngôi thứ ba: 'chàng', 'nàng', 'hắn', 'nàng ấy', 'chàng ấy'.\n\n";
    }

    instructions +=
      "3. QUY ĐỊNH VỀ GIỚI TÍNH ĐỘNG VẬT, 'TIỂU TỪ TƯỜNG' / 'TIỂU TỪ TÍNH', TỪ 'CON CÁI' & TUYỆT ĐỐI CẤM 'BÉ ĐỰC':\n" +
      "   - Khi gọi giới tính động vật / thú cưng (female/male animals): Dùng 'giống cái' (dành cho nữ/cái) và 'giống đực' (dành cho nam/đực).\n" +
      "   - QUY TẮC BẮT BUỘC VỀ 'TIỂU TỪ TƯỜNG' & 'TIỂU TỪ TÍNH': Cụm từ 'Tiểu Từ Tường' hay 'tiểu từ tính' (hoặc 'tiểu thư tính', chữ Hán '小雌性' trong thú thế, dị giới, huyền huyễn) ĐỀU BẮT BUỘC PHẢI DỊCH LÀ 'giống cái nhỏ' (hoặc 'nàng giống cái nhỏ', 'bé giống cái'). TUYỆT ĐỐI NGHIÊM CẤM dịch thành 'tiểu từ tường', 'tiểu từ tính' hay 'tiểu thư tính'!\n" +
      "   - LƯU Ý PHÂN BIỆT TỪ 'CON CÁI': Từ 'con cái' trong câu nói về con trẻ / thế hệ sau trong gia đình (ví dụ: 'cha mẹ nuôi dạy con cái', 'sinh con đẻ cái') mang nghĩa là 'children / offspring'. BẮT BUỘC giữ nguyên từ 'con cái' này, TUYỆT ĐỐI KHÔNG ĐƯỢC biến đổi thành 'giống cái'!\n" +
      "   - TUYỆT ĐỐI NGHIÊM CẤM DÙNG TỪ 'BÉ ĐỰC': Tuyệt đối không bao giờ dịch từ xưng hô, vai vế hay nhân vật nam nhỏ tuổi (như 弟弟, 弟, 雄崽, 崽崽) thành 'bé đực'. BẮT BUỘC dịch là 'đệ đệ' (trong cổ trang, thú thế, tiên hiệp) hoặc 'em trai' (trong hiện đại), hoặc 'tiểu đệ', 'ấu tể', 'bé con'. Từ 'bé đực' là vô nghĩa, thô kệch và sai văn phong trầm trọng!\n\n" +
      "4. CÁC QUY ĐỊNH CẤM KHÁC:\n" +
      "   - TUYỆT ĐỐI NGHIÊM CẤM dùng từ 'cứu tôi', 'cứu tôi với', 'cứu tui' (nghe sượng, thô, mất tự nhiên và không hay).\n" +
      "     + Khi nhân vật kêu cứu khẩn cấp / gặp nguy hiểm (như 救命, 救命啊, 救我, Help!): Dịch tự nhiên theo ngữ cảnh là 'Cứu mạng!', 'Cứu với!', 'Có ai không, cứu với!' hoặc 'Cứu ta với!' (trong cổ trang/tiên hiệp/thú thế).\n" +
      "     + Khi nhân vật than vãn, bất lực, trêu đùa, cảm thán hài hước (như 救命 trong văn nói/mạng): Dịch thoát ý linh hoạt thành 'Tiêu rồi!', 'Chết tôi rồi!', 'Trời đất ơi!', 'Bất lực thật sự!', 'Ai cứu nổi quả này!', 'Muốn trầm cảm luôn á!' hoặc 'Chịu luôn rồi!'.\n" +
      "   - TUYỆT ĐỐI NGHIÊM CẤM xưng 'tui' dưới mọi hình thức.\n" +
      "   - TUYỆT ĐỐI NGHIÊM CẤM dùng 'tớ - cậu' làm đại từ xưng hô mặc định (LƯU Ý CỰC KỲ QUAN TRỌNG: Chỉ cấm từ 'tớ' khi đóng vai trò xưng hô. Tuyệt đối KHÔNG cấm hay biến dạng các từ tiếng Việt thông dụng chứa từ 'tới' như 'tới lượt', 'tới nơi', 'đi tới'!).\n" +
      "   - QUY ĐỊNH TỪ CẢM THÁN: 'Ừm', 'Uh', 'Um', 'Hmm', '嗯' -> BẮT BUỘC chuyển dịch thành 'Ừ' dứt khoát.\n" +
      "   - TUYỆT ĐỐI NGHIÊM CẤM chêm từ tiếng Anh lai (như flex, check var, vibe, slay, cooked, status, drama, but, so...).\n" +
      "   - BẢO TOÀN NGHĨA GỐC TUYỆT ĐỐI, VĂN PHONG MƯỢT MÀ, KHÔNG LỘN XỘN TỐI NGHĨA.\n\n" +
      "5. QUY ĐỊNH DỊCH THỨ BẬC / PHÂN GIAI / CẤP ĐỘ (BẮT BUỘC DỊCH THÀNH CẤP 1 - CẤP 10+):\n" +
      "   - BẮT BUỘC chuyển các danh từ chỉ cấp bậc dạng 'giai' (一阶, 二阶... 八阶, 九阶, 十阶) hay Hán-Việt 'nhất giai', 'nhị giai', 'tam giai', 'tứ giai', 'ngũ giai', 'lục giai', 'thất giai', 'bát giai', 'cửu giai', 'thập giai' THÀNH CẤP SỐ TIẾNG VIỆT:\n" +
      "     + 'bát giai' (八阶) -> 'cấp 8'\n" +
      "     + 'cửu giai' (九阶) -> 'cấp 9'\n" +
      "     + 'thập giai' (十阶) -> 'cấp 10'\n" +
      "     + 'nhất giai' -> 'cấp 1', 'nhị giai' -> 'cấp 2', 'tam giai' -> 'cấp 3', 'tứ giai' -> 'cấp 4', 'ngũ giai' -> 'cấp 5', 'lục giai' -> 'cấp 6', 'thất giai' -> 'cấp 7'\n" +
      "   - TUYỆT ĐỐI NGHIÊM CẤM để nguyên từ Hán-Việt 'bát giai', 'cửu giai', 'thập giai'.\n\n" +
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
          "   - Hãy dịch trung thành, chuẩn xác, mượt mà theo đúng nội dung và cấu trúc nguyên bản của văn bản gốc.\n\n") +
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
      (bypassCensorship
        ? "8. QUY ĐỊNH LÁCH KIỂM DUYỆT TỪ NGỮ NHẠY CẢM MẠNG XÃ HỘI (TIKTOK / YOUTUBE / FACEBOOK) [ĐANG BẬT]:\n" +
          "   - Nhằm vượt qua bộ lọc quét từ khóa nhạy cảm / vi phạm tiêu chuẩn cộng đồng / bóp tương tác trên TikTok, YouTube, Facebook, BẮT BUỘC thay thế các từ nhạy cảm thành từ lách luật tấu hài:\n" +
          "     + 'giết chết' -> BẮT BUỘC đổi thành 'tiễn đăng xuất'\n" +
          "     + 'giết người' -> BẮT BUỘC đổi thành 'tiễn người ta đi thỉnh kinh'\n" +
          "     + 'giết' -> BẮT BUỘC đổi thành 'tiễn đi'\n" +
          "     + 'chết' -> BẮT BUỘC đổi thành 'ngủm củ tỏi'\n" +
          "     + 'chết tiệt' -> BẮT BUỘC đổi thành 'bà cha nó'\n" +
          "     + 'chết chóc' -> BẮT BUỘC đổi thành 'bay màu'\n" +
          "     + 'đánh nhau' -> BẮT BUỘC đổi thành 'giao lưu võ thuật'\n" +
          "     + 'đánh đập' / 'bạo lực' -> BẮT BUỘC đổi thành 'tác động vật lý'\n" +
          "     + 'đánh chết' -> BẮT BUỘC đổi thành 'tác động vật lý tới ngủm'\n" +
          "     + 'máu' -> BẮT BUỘC đổi thành 'siro' (máu me -> 'siro dâu', đẫm máu -> 'đẫm siro')\n" +
          "     + 'tự tử' -> BẮT BUỘC đổi thành 'tự đăng xuất'\n" +
          "     + 'tự sát' -> BẮT BUỘC đổi thành 'tự rút phích cắm'\n" +
          "     + 'đi tù' -> BẮT BUỘC đổi thành 'đi ăn cơm nhà nước' (ngồi tù -> 'mặc áo kẻ sọc')\n" +
          "     + 'ma túy' -> BẮT BUỘC đổi thành 'mai thúy' (thuốc phiện -> 'bột mì')\n" +
          "     + 'hiếp dâm' -> BẮT BUỘC đổi thành 'làm chuyện đồi bại' (cưỡng bức -> 'ép uổng con nhà người ta')\n" +
          "     + 'tình dục' -> BẮT BUỘC đổi thành 'chuyện nhạy cảm'\n" +
          "   - TUYỆT ĐỐI KHÔNG để nguyên từ 'giết', 'chết', 'máu', 'tự tử' trong bản dịch khi chế độ này đang bật.\n\n"
        : "") +
      "9. QUY TẮC CÂU HỎI TU TỪ & NGHI VẤN XÁC NHẬN (TUYỆT ĐỐI KHÔNG DỊCH THÀNH PHỦ ĐỊNH TRẦN THUẬT '...ĐÂU'):\n" +
      "   - Khi câu gốc là câu hỏi tu từ, câu hỏi vặn lại, chất vấn, nghi vấn khẳng định hoặc tìm kiếm sự xác nhận (ví dụ tiếng Trung: '不是……吗?', '难道……吗?', '莫非……?', '你不是想……吗?' hoặc tiếng Anh: 'Isn't it...?', 'Aren't you wanting to...?', 'Didn't you say...?'):\n" +
      "     + BẮT BUỘC DỊCH THÀNH CÂU HỎI TU TỪ / XÁC NHẬN TỰ NHIÊN: 'Không phải... sao?', 'Không phải... à?', 'Không phải... hả?', 'Chẳng phải... hay sao?', 'Không phải là... ư?', 'Chẳng lẽ... hay sao?'.\n" +
      "     + VÍ DỤ CỤ THỂ BẮT BUỘC:\n" +
      "       * Gốc: '不是想见我哥吗？' -> BẮT BUỘC DỊCH: 'Không phải muốn gặp anh tôi sao?' hoặc 'Không phải muốn gặp anh tôi à?' (hoặc 'Chẳng phải muốn gặp anh tôi hay sao?').\n" +
      "     + LỖI CẤM KỴ TUYỆT ĐỐI: TUYỆT ĐỐI CẤM NGẶT dịch thành 'Không phải muốn gặp anh tôi đâu.' (Đây là lỗi dịch cực kỳ ngớ ngẩn và kì cục: biến một câu hỏi tu từ/xác nhận thành một câu trần thuật phủ định cụt lủn trái ngược hoàn toàn ý đồ và ngữ khí của nhân vật!).\n" +
      "     + TUYỆT ĐỐI KHÔNG được thêm từ 'đâu' hoặc 'không đâu' vào các câu hỏi nghi vấn tu từ xác nhận này!\n\n";
  }

  if (humanMode && targetLang === "vi" && (style === "genz" || style === "cheeky_serious")) {
    instructions +=
      "\n[CHẾ ĐỘ VIẾT NHƯ NGƯỜI THẬT – CỢT NHẢ CÓ KIỂM SOÁT]:\n" +
      "1. Viết câu Việt gọn, có nhịp nói tự nhiên; ưu tiên động từ mạnh, cách nói đời thường và câu chốt có duyên.\n" +
      "2. Khi nguyên tác có sự trớ trêu, mỉa mai, khoe khoang, giả vờ, bất lực hoặc chọc ghẹo, hãy làm bật sắc thái đó bằng cách chọn từ sắc sảo và hài hước. Với câu đời thường trung tính, vẫn có thể dùng nhịp nói lanh lẹ, tinh nghịch nếu hợp nhân vật, nhưng không tự thêm câu đùa hay punchline mới.\n" +
      "3. Không bắt buộc dùng các từ như ‘keo lỳ’, ‘hết nước chấm’, ‘báo thủ’, ‘trà xanh’, ‘bạch liên hoa’ hay bất kỳ meme cụ thể nào. Chỉ dùng khi thật sự đúng nghĩa; thay đổi cách diễn đạt để tránh lặp.\n" +
      "4. Không tăng mức xúc phạm. Nếu nguyên tác chỉ trêu nhẹ thì bản dịch cũng trêu nhẹ; chỉ dùng lời nặng khi nguyên tác thực sự gay gắt. Không tự gán nhãn miệt thị như ‘ả ta’, ‘mụ ta’, ‘con mụ’ cho nhân vật.\n" +
      "5. Chốt xưng hô theo bối cảnh, tuổi tác và quan hệ; ưu tiên ma trận xưng hô hoặc thiết lập nhân vật đã cung cấp. Không tự chuyển sang ‘tao - mày’ chỉ để câu nghe hài.\n" +
      "6. Giữ nguyên bố cục, số dòng, dấu câu và dấu ngoặc có ý nghĩa của văn bản nguồn; không tự xóa dấu ngoặc kép, không thêm lời dẫn, lời bình hay kết luận ngoài phần cần dịch.\n" +
      "7. Đọc lại như lời thoại của người thật: câu nào gượng, lố, khó hiểu hoặc sai sắc thái thì viết lại đơn giản hơn.\n";
  }

  const selectedTrends = selectRelevantTrends({ sampleText, style, novelGenre, trendIntensity });
  if (selectedTrends.length > 0) {
    const trendGuideBlocks = selectedTrends.map(t => {
      let attributionRule = "";
      if (t.attributedPerson) {
        attributionRule = t.quoteVerified
          ? `Gắn với phát ngôn xác thực của ${t.attributedPerson}. Chỉ dùng khi đúng ngữ cảnh.`
          : `Chỉ dùng như khuôn meme độc lập. Không được khẳng định đây là phát ngôn nguyên văn của ${t.attributedPerson}.`;
      }

      return [
        `- TREND / MEME: "${t.term}"`,
        `  Ý nghĩa: ${t.vietnameseMeaning}`,
        `  Cảm xúc: ${t.emotionTags?.join(", ") || "Hài hước/Cảm thán"}`,
        `  Hành vi giao tiếp: ${t.speechActs?.join(", ") || "Bình luận/Bộc phát"}`,
        `  Dùng khi: ${t.useWhen?.join("; ") || "Ngữ cảnh giao tiếp phù hợp"}`,
        `  Tránh khi: ${t.avoidWhen?.join("; ") || "Ngữ cảnh nghiêm túc, bi thương, y tế, pháp lý"}`,
        t.exampleGenz ? `  Ví dụ GenZ: "${t.exampleGenz}"` : "",
        t.rewritePatterns && t.rewritePatterns.length > 0 ? `  Khuôn viết lại: ${t.rewritePatterns.join(" | ")}` : "",
        attributionRule ? `  Quy tắc nguồn: ${attributionRule}` : ""
      ].filter(Boolean).join("\n");
    }).join("\n\n");

    instructions +=
      "\n[DANH SÁCH TREND ĐÃ CHỌN LỌC DÀNH CHO BẢN DỊCH]:\n" +
      "Dưới đây là các khuôn trend/meme đã được hệ thống lựa chọn dựa trên phân tích bối cảnh. Hãy chủ động linh hoạt lồng ghép vào bản dịch ở những câu thực sự phù hợp để tạo nên câu thoại mặn mòi, sắc sảo:\n\n" +
      trendGuideBlocks + "\n\n" +
      "QUY TẮC SỬ DỤNG TREND TRONG PHỤ ĐỀ / HỘI THOẠI:\n" +
      "- Giữ nguyên ánh xạ 1:1, không xóa hay thêm dòng.\n" +
      "- Được phép biến đổi từ ngữ trong 'translatedText' để chèn trend tự nhiên.\n" +
      "- Không kéo một trend thành lời thoại quá dài so với câu gốc.\n" +
      "- Không lặp lại cùng một trend trong vòng 12 dòng gần nhau; không ghép hai trend vào cùng một câu.\n" +
      "- Ưu tiên câu có cảm xúc rõ như bất ngờ, bất lực, mỉa mai, trêu chọc; câu trung tính thì giữ tự nhiên, không cố chèn.\n" +
      "- Trend là điểm nhấn, không phải nghĩa mới: không thêm tình tiết, nhân vật, hành động hay lời phán xét ngoài câu gốc.\n";
  }

  if (targetLang === "vi" && novelGenre && novelGenre !== "none") {
    let novelRules = "";
    const isAutoPronoun = !novelPronoun || novelPronoun === "auto" || novelPronoun === "none";

    if (novelGenre === "modern") {
      novelRules +=
        "\n[TRỰC THUỘC - THỂ LOẠI HIỆN ĐẠI]: TUYỆT ĐỐI NGHIÊM CẤM chèn/chêm từ ngữ, từ lóng hoặc liên từ tiếng Anh (như visual, vibe, body, status, drama, but, so, v.v.). Bản dịch hiện đại phải thuần Việt mộc mạc, gần gũi đời sống Việt Nam. BẮT BUỘC giữ đúng nghĩa gốc, không được bóp méo hay làm lệch ý truyện, câu từ phải tự nhiên trôi chảy và dễ hiểu, không được lộn xộn tối nghĩa.\n" +
        "QUY ĐỊNH NGÔI THỨ BA TRONG VĂN PHONG HIỆN ĐẠI: Lời dẫn chuyện hoặc khi nhân vật nhắc tới người khác ở ngôi thứ 3 BẮT BUỘC dùng linh hoạt bộ đại từ hiện đại: 'hắn', 'cô ta', 'cô ấy', 'anh ta', 'anh ấy', 'ông ấy', 'bà ấy', 'ả ta', 'nó'. TUYỆT ĐỐI NGHIÊM CẤM dùng đại từ cổ trang như 'chàng', 'nàng', 'chàng ấy', 'nàng ấy'.\n" +
        "XƯNG HÔ THEO ĐÚNG TỪNG LOẠI MỐI QUAN HỆ: Bạn bè/xã giao bình thường dùng 'tôi - cậu' (hoặc 'tôi - anh'/'tôi - cô' nếu lệch vai vế); người yêu (chưa cưới) dùng 'anh - em'/'em - anh'; vợ chồng tiếp tục 'anh - em'/'em - anh' (có thể thêm 'vợ - chồng' khi thân mật); cha/mẹ - con cái dùng thống nhất 'ba - con' và 'mẹ - con'. Ưu tiên văn phong Gen Z hài hước, gần gũi nhưng vẫn giữ đúng nghĩa gốc.";
      if (!isAutoPronoun) {
        novelRules += " Xưng hô chỉ định: \"" + novelPronoun + "\".";
      } else {
        novelRules += " Tự động phân tích quan hệ nhân vật hiện đại cụ thể để chọn xưng xô ấm áp đời thường tiếng Việt phù hợp (như tôi - cậu, anh - em, tôi - em, tao - mày, chị - em).";
      }
    } else if (novelGenre === "ancient") {
      novelRules +=
        "\n[TRỰC THUỘC - THỂ LOẠI CỔ ĐẠI / CỔ TRANG TRUNG HOA]:\n" +
        "- HỆ THỐNG XƯNG HÔ BẮT BUỘC:\n" +
        "  + GIAO TIẾP THÔNG THƯỜNG / CHƯA THÂN MẬT: BẮT BUỘC xưng 'ta - ngươi' (mình xưng 'ta', gọi đối phương là 'ngươi'). Tuyệt đối không gọi chàng/nàng bừa bãi khi chưa thân mật.\n" +
        "  + QUAN HỆ THÂN MẬT KIỂU VỢ CHỒNG, NGƯỜI YÊU: BẮT BUỘC xưng 'ta - chàng' (nữ xưng với nam) và 'ta - nàng' (nam xưng với nữ). TUYỆT ĐỐI CẤM xưng 'anh - em' hay 'tôi - em'!\n" +
        "  + CHỈ ĐƯỢC XƯNG 'TA': Tất cả nhân vật BẮT BUỘC chỉ được tự xưng là 'ta' (hoặc địa vị đặc thù như 'trẫm', 'thiếp', 'bản tôn', 'thần', 'lão phu'), TUYỆT ĐỐI NGHIÊM CẤM dùng từ 'tôi' để tự xưng mình.";
      if (!isAutoPronoun) {
        novelRules += " Hãy sử dụng cặp đại từ xưng hô cổ trang tiếng Việt chỉ định sau: \"" + novelPronoun + "\".";
      } else {
        novelRules += " Tự động nhận diện bối cảnh: thông thường xưng 'ta - ngươi'; khi thân mật kiểu vợ chồng/người yêu BẮT BUỘC xưng 'ta - chàng', 'ta - nàng'; danh xưng quan trường 'trẫm - ái khanh', tôn sư 'sư phụ - đồ nhi' theo đúng phong vị cổ kính.";
      }
    } else if (novelGenre === "beast") {
      novelRules +=
        "\n[TRỰC THUỘC - THỂ LOẠI THÚ THẾ / BEAST WORLD / NHÂN THÚ PHÉP THUẬT DÃ NGOẠI]:\n" +
        "- 'Female/Male': Thú nhân phân chia vai trò rõ rệt: 'Giống cái' (hoặc thú nhân nữ) và 'Giống đực' (hoặc thú nhân nam).\n" +
        "- HỆ THỐNG XƯNG HÔ BẮT BUỘC TRONG THÚ THẾ:\n" +
        "  + GIAO TIẾP THÔNG THƯỜNG / CHƯA THÂN MẬT (người lạ, bộ lạc, đồng tộc, chiến hữu, bạn bè, đối thủ): BẮT BUỘC xưng 'ta - ngươi'. Tuyệt đối không gọi chàng/nàng khi chưa thân mật.\n" +
        "  + QUAN HỆ THÂN MẬT KIỂU VỢ CHỒNG, NGƯỜI YÊU, BẠN LỮ: BẮT BUỘC xưng 'ta - chàng' (giống cái/nữ xưng với phu quân/người yêu) và 'ta - nàng' (giống đực/nam xưng với bạn lữ/nương tử). TUYỆT ĐỐI KHÔNG DÙNG 'anh - em' hay 'tôi - cô'!\n" +
        "- QUY TẮC CỰC KỲ QUAN TRỌNG VỀ 'HÙNG THÚ' & 'BÉ ĐỰC':\n" +
        "  + KHI VĂN BẢN GỐC XUẤT HIỆN TỪ 'HÙNG THÚ' HOẶC NHẮC TỚI GIỐNG ĐỰC, BẮT BUỘC dịch là 'giống đực', 'thú đực' hoặc 'thú nhân nam'. TUYỆT ĐỐI NGHIÊM CẤM dịch 'hùng thú' thành 'gấu thú', 'chú gấu', 'gấu', 'gấu đực' hay 'con gấu'. Chỉ dịch là 'gấu' nếu nguyên tác viết rõ ràng về loài gấu động vật (Bear). Khi văn bản gốc xuất hiện từ 'thư thú', BẮT BUỘC dịch là 'giống cái'.\n" +
        "  + TUYỆT ĐỐI NGHIÊM CẤM DÙNG TỪ 'BÉ ĐỰC': Tuyệt đối không bao giờ dịch từ chỉ em trai (弟弟, 弟) hoặc con nhỏ, thú con (雄崽, 崽崽) thành 'bé đực'! BẮT BUỘC dịch là 'đệ đệ' (hoặc 'tiểu đệ', 'ấu tể', 'bé con'). Xưng hô giữa các nhân vật với em trai là 'đệ đệ' hoặc 'huynh - đệ'!\n" +
        "- 'Little Female / Young Female': Cụm từ 'Tiểu Từ Tường', 'tiểu từ tính' hay 'tiểu thư tính' (chữ Hán: 小雌性, hoặc tiểu á thú 小亚兽) xuất hiện trong truyện thú thế BẮT BUỘC PHẢI DỊCH LÀ 'giống cái nhỏ' (hoặc 'nàng giống cái nhỏ', 'bé giống cái'). TUYỆT ĐỐI NGHIÊM CẤM dịch thành 'tiểu từ tường', 'tiểu từ tính' hay 'tiểu thư tính'!\n" +
        "- Mùi vị thuật ngữ khác: 'Mate/Companion' dịch là 'Bạn lữ', 'Beast form' dịch là 'Thú hình/Bản thể thú', 'Beast core' dịch là 'Tinh hạch' hoặc 'thú hạch'.\n" +
        "- TUYỆT ĐỐI KHÔNG dùng đại từ kiểu 'huynh - muội', 'sư phụ - đồ nhi', 'huynh đệ đồng môn' trừ phi thực sự là anh em ruột hay thầy trò dòng tộc trong ngữ cảnh cụ thể.\n" +
        "- TUYỆT ĐỐI KHÔNG sử dụng các từ xưng hô quá hiện đại, đời thường hoặc dân dã như 'tôi', 'tao', 'tớ', 'mày', 'bạn', 'anh/em' cho hội thoại giữa các nhân vật thú nhân giả tưởng.\n" +
        "- Đối với ngôi thứ ba (she/he/it/they), tuyệt đối ưu tiên chuyển dịch thành các từ cổ phong dã ngoại tự nhiên như 'nàng', 'nàng ta', 'hắn', 'hắn ta', 'bản thể thú của hắn', 'ả', 'ả ta' thay vì 'cô ấy', 'cậu ấy', 'anh ấy'.\n";
      if (!isAutoPronoun) {
        novelRules += " Hãy sử dụng cặp đại từ nhân xưng dưới đây để giữ sự nhất quán tuyệt đối trong suốt hội thoại truyện thú nhân: \"" + novelPronoun + "\". Tuyệt đối không được chêm phối các đại từ hiện đại 'tôi/tớ/cậu/bạn/mày/tao/ta - ngươi' hay 'thiếp' lạc lòng nếu đã chỉ định rõ cặp nhân xưng này.";
      } else {
        novelRules += " BẮT BUỘC: giao tiếp thông thường xưng 'ta - ngươi'; khi thân mật yêu đương hoặc vợ chồng/bạn lữ BẮT BUỘC xưng 'ta - chàng', 'ta - nàng' để giữ đúng âm hưởng dã ngoại nguyên thủy và chuẩn tình cảm.";
      }
    } else if (novelGenre === "abo") {
      novelRules +=
        "\n[BẮT BUỘC - THỂ LOẠI TRUYỆN OMEGA ALPHA / ABO VERSE]: Bạn đang dịch truyện bối cảnh ABO giả tưởng tương lai viễn tưởng hoặc đô thị sinh học đặc biệt.\n" +
        "Các thuật ngữ sinh học độc quyền của thế giới ABO bắt buộc phải biết rõ và chuyển ngữ chuẩn xác cho độc giả mê truyện:\n" +
        "- 'Pheromone': Dịch tuyệt đối mượt là 'Tin tức tố'. Tuyệt đối KHÔNG dịch là pheromone/chất kích thích/phê-rô-môn/mùi cơ thể thô thiển!\n" +
        "- 'Alpha': Giữ nguyên là 'Alpha'.\n" +
        "- 'Beta': Giữ nguyên là 'Beta'.\n" +
        "- 'Omega': Giữ nguyên là 'Omega'.\n" +
        "- 'Enigma': Giữ nguyên là 'Enigma'.\n" +
        "- 'Heat period / Rut period': Dịch là 'Kỳ phát nhiệt' hoặc 'kỳ phát tình' đối với Omega; và 'Kỳ mẫn cảm' hoặc 'kỳ phát tình' đối với Alpha.\n" +
        "- 'Marking': Dịch là 'Đánh dấu'.\n" +
        "- 'Gland': Dịch là 'Tuyến thể'.\n" +
        "- 'Suppressants': Dịch là 'Thuốc ức chế' hoặc 'miếng dán gáy tuyến thể'.\n" +
        "- 'Destined mate': Dịch là 'Bạn đời định mệnh' hoặc 'bạn lữ liên kết'.\n";
      if (!isAutoPronoun) {
        novelRules += " Hãy sử dụng cặp đại từ nhân xưng dưới đây trong đoạn dịch truyện ABO: \"" + novelPronoun + "\".";
      } else {
        novelRules += " Phân tích sâu sắc thái cực Alpha bá đạo và Omega yếu nhạy quyến rũ để chọn cặp xưng hô thích hợp nhất.";
      }
    } else if (novelGenre === "nien_dai") {
      novelRules +=
        "\n[BẮT BUỘC - THỂ LOẠI TRUYỆN NIÊN ĐẠI TRUNG QUỐC (CHRONOLOGICAL/ERA FICTION)]:\n" +
        "Các thuật ngữ đặc trưng của thể loại này bắt buộc phải dịch mượt mà và chuẩn xác theo đúng quy chuẩn cộng đồng ngôn tình niên đại Việt Nam:\n" +
        "- 'Military wife': Dịch chuẩn là 'Quân tẩu' (vợ quân nhân/sĩ quan).\n" +
        "- 'To accompany the army': Dịch chuẩn là 'Theo quân' hoặc 'tùy quân'.\n" +
        "- 'Educated youth': Dịch chuẩn là 'Tri thanh' hoặc 'thanh niên tri thức'.\n" +
        "- 'Ten-thousand-yuan household': Dịch chuẩn là 'Hộ vạn tệ'.\n" +
        "- 'Ration coupons': Dịch chuẩn là 'Tem phiếu' (lương phiếu, nhục phiếu, bố phiếu...).\n" +
        "- 'Coarse grains': Dịch chuẩn là 'Lương thực phụ' hoặc 'tạp lương'.\n" +
        "- 'Fine grains': Dịch chuẩn là 'Lương thực tinh'.\n" +
        "- 'Work points': Dịch là 'Điểm công'.\n" +
        "- 'Production team': Dịch là 'Đội sản xuất' hoặc 'đại đội'.\n" +
        "- 'Antagonist/toxic person': Dịch là 'Cực phẩm'.\n" +
        "Quy tắc xưng hô bối cảnh Niên Đại:\n" +
        "- Với quan hệ vợ chồng, người yêu: Ưu tiên xưng hô ấm áp đời thường là 'anh - em' hoặc 'ông xã - bà xã', 'đồng chí - tôi'. Tránh dịch thô thành 'tôi - cô', 'tôi - bạn'.\n" +
        "- Với thanh niên tri thức và người dân làng quê: Thể hiện sự tôn trọng, mộc mạc và gần gũi nông thôn bằng các cặp xưng hô như 'đồng chí tri thanh', 'bác', 'chú', 'thím', 'thím Ba', 'bác Cả'.\n";
      if (!isAutoPronoun) {
        novelRules += " Hãy sử dụng cặp đại từ nhân xưng dưới đây để giữ sự nhất quán tuyệt đối: \"" + novelPronoun + "\".";
      } else {
        novelRules += " Tự động phân tích sâu sắc các quan hệ gia đình nông thôn, quân đội đồn trú, thanh niên tri thức thời kỳ thập niên 80 để chọn xưng hô gần gũi, ấm áp nhất.";
      }
    }
    instructions += novelRules;
  }

  return instructions;
}

const SHARED_DETECTION_SCHEMA_PROPERTIES = {
  detectedCharacters: {
    type: Type.ARRAY,
    description: "Danh sách tất cả các nhân vật được phát hiện kèm vai trò trong phân đoạn vừa dịch.",
    items: {
      type: Type.OBJECT,
      properties: {
        original: { type: Type.STRING },
        mapped: { type: Type.STRING },
        role: { type: Type.STRING, description: "Ghi chú / vai trò nhân vật BẮT BUỘC 100% BẰNG TIẾNG VIỆT (ví dụ: Nam chính, Nữ chính, Bạn thân, Cấp trên, Trợ lý, Mẹ... CẤM TIẾNG ANH)" }
      },
      required: ["original", "mapped", "role"]
    }
  },
  detectedHonorifics: {
    type: Type.ARRAY,
    description: "Danh sách từ xưng hô, thân tộc hoặc danh xưng ngôi 3 phát hiện trong câu",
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
  try {
    const {
      text,
      sourceLang = "auto",
      targetLang = "vi",
      style = "genz",
      novelGenre,
      novelPronoun,
      characterNames,
      honorificTerms,
      characterRelationships,
      fullContext,
      storySummary,
      storyName,
      isSubtitle: rawIsSubtitle,
      isLongText: rawIsLongText,
      hasTimeOrSubtitle: rawHasTimeOrSubtitle,
      humanMode,
      trendIntensity = "bold",
      emotionalIntensity = "dramatic",
      contentSafetyMode = "faithful",
      enableTtsEmotionTags = true,
      enableStoryNarration = false,
      bypassCensorship = false
    } = req.body;

    const dynamicTemp = (style === "cheeky_serious" || style === "genz" || style === "genz_us") ? 0.65 : 0.4;

    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Văn bản không được để trống" });
    }

    let isSubtitle = rawIsSubtitle;
    let isLongText = rawIsLongText;
    let hasTimeOrSubtitle = rawHasTimeOrSubtitle;

    if (isSubtitle === undefined) {
      isSubtitle = Boolean(
        text.includes("-->") ||
        /^\d+\s*\n\d\d:\d\d/m.test(text) ||
        /^\d\d:\d\d:\d\d/m.test(text)
      );
    }
    if (isLongText === undefined) {
      isLongText = text.length > 8000 || text.split("\n").length > 50;
    }
    if (hasTimeOrSubtitle === undefined) {
      hasTimeOrSubtitle = isSubtitle || /\d\d:\d\d/.test(text);
    }

    const fullContextHash = fullContext ? crypto.createHash("sha256").update(fullContext).digest("hex") : "";
    const storySummaryHash = storySummary ? crypto.createHash("sha256").update(storySummary).digest("hex") : "";
    const honorificTermsHash = honorificTerms && Array.isArray(honorificTerms)
      ? crypto.createHash("sha256").update(JSON.stringify(honorificTerms)).digest("hex") : "";
    const characterRelationshipsHash = characterRelationships && Array.isArray(characterRelationships)
      ? crypto.createHash("sha256").update(JSON.stringify(characterRelationships)).digest("hex") : "";

    const cacheKey = JSON.stringify({
      text, sourceLang, targetLang, style, novelGenre, novelPronoun, characterNames,
      honorificTermsHash, characterRelationshipsHash, fullContextHash, storySummaryHash,
      storyName, isSubtitle, isLongText, hasTimeOrSubtitle, humanMode, trendIntensity,
      emotionalIntensity, contentSafetyMode, enableTtsEmotionTags, enableStoryNarration, bypassCensorship
    });

    const cached = translationCache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < 600000)) {
      return res.json({
        status: "success",
        translatedText: cached.translatedText,
        explanation: cached.explanation,
        detectedCharacters: cached.detectedCharacters || [],
        detectedHonorifics: cached.detectedHonorifics || [],
        detectedRelationships: cached.detectedRelationships || [],
        storyInsight: cached.storyInsight || "",
        plotSummaryUpdate: cached.plotSummaryUpdate || "",
        cached: true
      });
    }

    const ai = getGeminiSDK();

    let systemInstruction = buildTranslationStyleInstruction({
      sourceLang, targetLang, style, novelGenre, novelPronoun, characterNames,
      fullContext, humanMode, trendIntensity, emotionalIntensity, contentSafetyMode,
      enableTtsEmotionTags, enableStoryNarration, bypassCensorship, sampleText: text
    });

    if (targetLang === "vi") {
      let antiEnglishConstraint =
        "\n[QUY TẮC DÙNG TIẾNG ANH TRONG BẢN DỊCH TIẾNG VIỆT]:\n" +
        "- Không chêm liên từ hoặc câu đệm tiếng Anh như ‘But’, ‘And’, ‘So’, ‘Actually’, ‘Maybe’, ‘Because’, ‘No’, ‘Yes’ chỉ để làm màu.\n" +
        "- Ưu tiên tiếng Việt tự nhiên. Tuy nhiên, được giữ tên riêng, thuật ngữ chuyên môn và từ vay mượn/slang đã quen thuộc nếu đúng nghĩa, đúng ngữ cảnh; riêng phong cách Gen Z, Cợt Nhả Có Duyên hoặc Hot Trend Mỹ có thể dùng trend gốc như ‘aura’, ‘farm aura’, ‘check var’, ‘delulu’ khi danh sách trend đã chọn hoặc câu gốc thực sự cần.\n" +
        "- Với phong cách Chuyên Nghiệp, Công Sở và Giao Tiếp, tránh tiếng Anh không cần thiết; không dịch sai thuật ngữ chỉ để ép thuần Việt.\n";

      if (novelGenre === "ancient") {
        antiEnglishConstraint +=
          "- ĐẶC BIỆT KHI DỊCH THỂ LOẠI CỔ ĐẠI / CUNG ĐÌNH / DÃ SỬ ('ancient'): Tuyệt đối nghiêm cấm sự xuất hiện của bất kỳ từ tiếng Anh hay tiếng lóng phương Tây hiện đại nào. Bạn phải dịch sang thuật ngữ Hán Việt nguyên bản cổ phong.\n";
      }
      systemInstruction += antiEnglishConstraint;
    }

    if (characterNames && Array.isArray(characterNames) && characterNames.length > 0) {
      let nameRules = "\n[BẮT BUỘC - QUY TẮC NHỚ & NHẤT QUÁN TÊN NHÂN VẬT]: Khi gặp các từ hoặc tên nhân vật nguyên bản dưới đây trong văn bản gốc, hãy dịch chính xác tuyệt đối sang tên dịch tiếng Việt tương ứng chỉ định dưới đây, không tự ý dịch chệch nghĩa hay đổi tên linh tinh:";
      characterNames.forEach((n: { original: string; mapped: string }) => {
        if (n.original?.trim() && n.mapped?.trim()) {
          nameRules += "\n- Tên gốc \"" + n.original.trim() + "\" dịch thành \"" + n.mapped.trim() + "\"";
        }
      });
      systemInstruction += nameRules;
    }

    if (honorificTerms && Array.isArray(honorificTerms) && honorificTerms.length > 0) {
      let honorificRules = "\n[BẮT BUỘC - QUY TẮC XƯNG HÔ & DANH XƯNG NGÔI 3]: Khi gặp các từ xưng hô, vai vế gia đình hoặc danh xưng ngôi thứ 3 dưới đây trong văn bản gốc, hãy dịch/chuyển ngữ chính xác theo quy định bên dưới, giữ sự tự nhiên và đúng vai vế:";
      honorificTerms.forEach((h: { original: string; mapped: string; type?: string }) => {
        if (h.original?.trim() && h.mapped?.trim()) {
          honorificRules += "\n- Từ xưng hô gốc \"" + h.original.trim() + "\" -> dịch/xưng hô thành \"" + h.mapped.trim() + "\"" + (h.type ? ` (loại: ${h.type})` : "");
        }
      });
      systemInstruction += honorificRules;
    }

    if (characterRelationships && Array.isArray(characterRelationships) && characterRelationships.length > 0) {
      const seenPairKeys = new Set<string>();
      const dedupedRels: { personA: string; personB: string; aToB: string; bToA?: string; context?: string; note?: string }[] = [];

      characterRelationships.forEach((rel: { personA: string; personB: string; aToB: string; bToA?: string; context?: string; note?: string }) => {
        if (!rel.personA?.trim() || !rel.personB?.trim() || !rel.aToB?.trim()) return;
        const a = rel.personA.trim();
        const b = rel.personB.trim();
        const canonicalKey = a.toLowerCase() < b.toLowerCase() ? `${a.toLowerCase()}#_#${b.toLowerCase()}` : `${b.toLowerCase()}#_#${a.toLowerCase()}`;
        if (!seenPairKeys.has(canonicalKey)) {
          seenPairKeys.add(canonicalKey);
          dedupedRels.push(rel);
        }
      });

      let matrixRules = "\n[BẮT BUỘC - MA TRẬN XƯNG HÔ GIỮA CÁC CẶP NHÂN VẬT]:\n" +
        "Dưới đây là Bảng quy chuẩn xưng hô cụ thể giữa từng cặp nhân vật trong tác phẩm (Ai nói với ai thì xưng hô như thế nào). Bạn BẮT BUỘC PHẢI TUÂN THỦ CHÍNH XÁC 100% khi nhân vật tương ứng đối thoại:\n";
      dedupedRels.forEach((rel) => {
        const a = rel.personA.trim();
        const b = rel.personB.trim();
        const a2b = rel.aToB.trim();
        const b2a = rel.bToA?.trim();
        const ctx = rel.context?.trim() ? ` [Bối cảnh: ${rel.context.trim()}]` : "";
        const nt = rel.note?.trim() ? ` (Ghi chú: ${rel.note.trim()})` : "";

        matrixRules += `• CẶP: "${a}" và "${b}"${ctx}${nt}:\n`;
        matrixRules += `   - Khi "${a}" nói chuyện / xưng hô với "${b}": "${a}" xưng hô là -> "${a2b}" (ví dụ: tôi - cậu / anh - em / ta - ngươi)\n`;
        if (b2a) {
          matrixRules += `   - Khi "${b}" nói chuyện / xưng hô với "${a}": "${b}" xưng hô ngược lại là -> "${b2a}" (ví dụ: tôi - em / tôi - anh / thần - bệ hạ)\n`;
        }
      });
      matrixRules += "LƯU Ý: Nếu 1 nhân vật nói chuyện với nhiều người khác nhau, hãy áp dụng đúng cặp xưng hô của từng người tương ứng theo bảng trên!\n";
      systemInstruction += matrixRules;
    }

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

    systemInstruction +=
      "\n[TỰ ĐỘNG ĐÚC KẾT BÀI HỌC Ý NGHĨA & CẬP NHẬT CỐT TRUYỆN]:\n" +
      "- 'storyInsight': Hãy đúc kết 1 bài học nhân sinh sâu sắc, ý nghĩa, góc nhìn triết lý cuộc sống hoặc chiêm nghiệm đắt giá từ tình huống, mâu thuẫn, hành động hoặc cái kết của các nhân vật trong phân đoạn vừa dịch (viết bằng tiếng Việt súc tích, truyền cảm hứng và sâu sắc, khoảng 1-2 câu).\n" +
      "- 'plotSummaryUpdate': Tóm tắt ngắn gọn 1-2 câu về sự kiện then chốt vừa diễn ra trong phân đoạn này (ví dụ: 'Nhân vật A phát hiện ra bí mật của B và quyết định...'). Nếu là văn bản rời rạc không có cốt truyện, hãy ghi tóm tắt nội dung chính ngắn gọn.\n";

    if (isSubtitle) {
      systemInstruction +=
        "\n[BẮT BUỘC KHÔNG ĐƯỢC THIẾU DÒNG - BẢO TOÀN CẤU TRÚC PHỤ ĐỀ SRT/VTT]:\n" +
        "- Văn bản đầu vào là định dạng phụ đề (phổ biến dạng số thứ tự chỉ mục, mốc thời gian dạng '00:13:05,133 sang 00:13:06,499' và các câu hội thoại lẻ tẻ).\n" +
        "- Bạn bắt buộc phải duy trì 100% cấu trúc phụ đề này ở đầu ra dịch. Giữ nguyên toàn bộ số chỉ mục (ví dụ: '275', '276', '277', '278') và mọi mốc thời gian của từng phân đoạn chính xác đến từng ký tự, không được thay đổi, dịch hay lược bỏ mốc thời gian.\n" +
        "- TUYỆT ĐỐI KHÔNG ĐƯỢC GỘP DÒNG, không được nhảy cóc, không được bỏ qua bất kỳ một phân đoạn phụ đề nào dù là ngắn nhất. Nếu đầu vào của người dùng kết thúc ở phân đoạn chỉ mục thứ 278, đầu ra dịch của bạn cũng bắt buộc phải có đầy đủ phần dịch đứng ở vị trí thứ 278.\n" +
        "- Hãy dịch lần lượt từng phân đoạn một cách đầy đủ và trọn vẹn từ đầu cho tới cuối văn bản gốc.\n" +
        "- Rất quan trọng: Không viết phần giải thích (explanation) dài dòng. Hãy viết cực kỳ ngắn gọn (ví dụ: chỉ ghi một từ 'OK') để tiết kiệm tối đa token dồn vào phần chính 'translatedText'.\n";
    } else if (isLongText) {
      systemInstruction +=
        "\n[KHÔNG ĐƯỢC DỊCH THIẾU - BẢO TOÀN SỐ DÒNG/ĐOẠN VĂN]:\n" +
        "- Văn bản nguồn khá dài. Bạn phải dịch một cách đầy đủ, chi tiết từ câu đầu tiên đến câu cuối cùng của văn bản.\n" +
        "- Tuyệt đối không tự ý cắt đuôi, không lược bỏ bớt các đoạn văn cuối, không tóm tắt hay kết thúc sớm.\n" +
        "- Giữ nguyên số lượng dòng trống rải rác hoặc cách xuống dòng của văn bản nguồn để người dùng dễ so sánh.\n" +
        "- Rất quan trọng: Hãy viết nội dung 'explanation' cực kỳ ngắn gọn (chỉ một câu hoặc một từ) để dành toàn bộ năng lượng và dung lượng token tối đa cho phần dịch tự nhiên 'translatedText'.\n";
    }

    if (hasTimeOrSubtitle) {
      systemInstruction +=
        "\n[BẮT BUỘC BẢO TOÀN GIỮ NGUYÊN 100% MỐC THỜI GIAN ĐÃ NHẬP - TUYỆT ĐỐI KHÔNG SỬA ĐỔI]:\n" +
        "- Văn bản đầu vào do người dùng cung cấp có chứa các mốc thời gian, giờ giấc (ví dụ dạng mốc phụ đề '00:13:05,133 đến 00:13:06,499' hoặc mốc giờ phút đơn lẻ '13:05', '12:52:03', v.v.).\n" +
        "- BẠN TUYỆT ĐỐI KHÔNG ĐƯỢC PHÉP TỰ Ý BIẾN ĐỔI, chỉnh sửa, dịch nghĩa, làm tròn, loại bỏ hay thêm bớt bất kỳ số liệu hay dấu ký tự nào trong các mốc thời gian đó. Hãy giữ nguyên gốc chính xác 100% từng con số, từng dấu hai chấm (:), dấu phẩy (,), dấu gạch nối hay mũi tên, khoảng trắng, v.v.\n" +
        "- Từng mốc thời gian mà người dùng đã nhập phải được gán lại đúng vị trí của nó trong kết quả dịch, nguyên trạng thái và hoàn toàn bất biến. Không được sai lệch hay tút bớt bất cứ ký tự nào.\n";
    }

    systemInstruction +=
      "\n[TỰ ĐỘNG PHÂN TÁCH: TÊN NHÂN VẬT vs TỪ XƯNG HÔ vs QUAN HỆ ĐỐI THOẠI]:\n" +
      "1. 'detectedCharacters': CHỈ CHIẾT XUẤT TÊN RIÊNG CỦA NHÂN VẬT THỰC SỰ (ví dụ: 'Lu Chen'/'Lục Trầm', 'Charlie'/'Sếp Charlie', 'Tiêu Viêm', 'Cố Thanh Bùi').\n" +
      "   - CẢNH BÁO QUAN TRỌNG: TUYỆT ĐỐI KHÔNG đưa các từ xưng hô, quan hệ thân tộc hoặc danh xưng ngôi 3 chung chung (như 'chú', 'thím', 'bác', 'cô', 'tiểu thư', 'thiếu gia', 'lão gia', 'phu nhân', 'tiên sinh', 'thúc thúc', 'thẩm thẩm', 'đại bá', 'nhị thúc', 'huynh', 'đệ', 'tỷ', 'muội', 'nha hoàn', 'quản gia', 'ông chủ', 'bà chủ', 'tài xế'...) vào danh sách 'detectedCharacters' này! Những từ đó KHÔNG PHẢI TÊN RIÊNG NHÂN VẬT.\n" +
      "   - 'role' (VAI TRÒ / GHI CHÚ NHÂN VẬT): BẮT BUỘC 100% PHẢI VIẾT BẰNG TIẾNG VIỆT TỰ NHIÊN (ví dụ: 'Nam chính', 'Nữ chính', 'Bạn bè', 'Trợ lý', 'Đồng nghiệp', 'Cha', 'Mẹ', 'Đệ đệ', 'Sát thủ'...). TUYỆT ĐỐI CẤM DÙNG TIẾNG ANH (không dùng 'Protagonist', 'Antagonist', 'Friend', 'Supporting Character', 'Manager', 'Assistant', 'Villain'...)!\n" +
      "   - CẢNH BÁO TUYỆT ĐỐI VỀ EM TRAI: NẾU CÓ NHÂN VẬT EM TRAI (弟弟, 弟, 雄崽...): BẮT BUỘC ghi vai trò là 'Đệ đệ' (hoặc 'Em trai'). TUYỆT ĐỐI CẤM ghi tên hoặc vai trò là 'bé đực'!\n" +
      "2. 'detectedHonorifics': NẾU PHÁT HIỆN CÁC TỪ XƯNG HÔ GIA ĐÌNH, KÍNH NGỮ HOẶC DANH XƯNG NGÔI 3 (ví dụ: '叔叔'/'chú', '婶婶'/'thím', '小姐'/'tiểu thư', '少爷'/'thiếu gia', '老爷'/'lão gia', '夫人'/'phu nhân', '先生'/'tiên sinh', '二叔'/'nhị thúc', '小雌性'/'giống cái nhỏ'...), hãy đưa vào danh sách 'detectedHonorifics' với các trường:\n" +
      "   - 'original': Từ gốc (ví dụ: '叔叔', '小姐', '小雌性')\n" +
      "   - 'mapped': Cách xưng hô tiếng Việt chuẩn (ví dụ: 'chú', 'tiểu thư', 'giống cái nhỏ')\n" +
      "   - QUY TẮC BẮT BUỘC: Nếu phát hiện '小雌性', 'tiểu từ tính', 'tiểu từ tường' hay 'tiểu thư tính': BẮT BUỘC map là 'giống cái nhỏ' (type: 'third_person' hoặc 'honorific'). Tuyệt đối không map là 'tiểu từ tường' hay 'tiểu từ tính'!\n" +
      "   - 'type': 'kinship' (thân tộc gia đình) | 'honorific' (kính ngữ / chức danh) | 'third_person' (danh xưng ngôi 3)\n" +
      "3. 'detectedRelationships': NẾU PHÁT HIỆN CẶP NHÂN VẬT ĐANG ĐỐI THOẠI VỚI NHAU, hãy trích xuất cặp xưng hô song phương giữa họ:\n" +
      "   - 'personA': Tên nhân vật A\n" +
      "   - 'personB': Tên nhân vật B\n" +
      "   - 'aToB': Cặp xưng hô khi A nói với B (ví dụ: 'tôi - cậu', 'anh - em', 'ta - ngươi', 'ca ca - đệ đệ', 'huynh - đệ')\n" +
      "   - 'bToA': Cặp xưng hô khi B nói ngược lại với A (ví dụ: 'tôi - em', 'tôi - anh', 'đệ đệ - ca ca', 'đệ - huynh')\n" +
      "   - 'context': Bối cảnh quan hệ BẮT BUỘC 100% VIẾT BẰNG TIẾNG VIỆT (ví dụ: 'Bạn bè/Đồng hành', 'Bạn lữ/Gia đình', 'Vợ chồng', 'Mẹ con', 'Huynh đệ', 'Cấp trên - cấp dưới'). TUYỆT ĐỐI CẤM DÙNG TIẾNG ANH VÀ TUYỆT ĐỐI CẤM TỪ 'BÉ ĐỰC'!\n" +
      "   - ĐẶC BIỆT Ở THÚ THẾ VÀ CỔ ĐẠI: Giao tiếp thông thường/bạn bè/chiến hữu xưng 'ta - ngươi'; khi thân mật kiểu vợ chồng, người yêu, bạn lữ BẮT BUỘC xưng 'ta - chàng' (nữ nói với nam) và 'ta - nàng' (nam nói với nữ). TUYỆT ĐỐI KHÔNG trích xuất 'anh - em' trong thú thế và cổ đại!\n" +
      "   - CẢNH BÁO QUAN TRỌNG CHỐNG TRÙNG LẶP: Mỗi cặp nhân vật (A và B) CHỈ ĐƯỢC XUẤT HIỆN DUY NHẤT 1 LẦN trong mảng! TUYỆT ĐỐI KHÔNG TẠO 2 DÒNG ĐẢO NGƯỢC NHAU! Nếu đã có dòng A và B với 'aToB' và 'bToA' thì NGHIÊM CẤM TẠO THÊM dòng B và A vì xưng hô ngược lại của B với A đã nằm trọn vẹn ở 'bToA' rồi.\n";

    let finalTranslatedText = "";
    let finalExplanation = "";
    let finalDetectedCharacters: any[] = [];
    let finalDetectedHonorifics: any[] = [];
    let finalDetectedRelationships: any[] = [];
    let finalStoryInsight = "";
    let finalPlotSummaryUpdate = "";
    const normalizedText = isSubtitle ? normalizeSubtitleBlocks(text.replace(/\r\n/g, "\n")) : text.replace(/\r\n/g, "\n");

    let usedChunking = false;

    if (isSubtitle) {
      usedChunking = true;
      const { blocks, preamble } = parseSubtitleText(normalizedText);

      interface TranslatableLine { blockIndex: number; lineIndex: number; text: string; }
      const translatableLines: TranslatableLine[] = [];
      for (let b = 0; b < blocks.length; b++) {
        const block = blocks[b];
        for (let l = 0; l < block.dialogueLines.length; l++) {
          const lineVal = block.dialogueLines[l];
          if (lineVal.trim() !== "") {
            translatableLines.push({ blockIndex: b, lineIndex: l, text: lineVal });
          }
        }
      }

      if (translatableLines.length === 0) {
        finalTranslatedText = normalizedText;
        finalExplanation = "Không phát hiện lời thoại cần dịch.";
        finalDetectedCharacters = [];
      } else {
        // Optimize subtitle batch size to 70 lines: dramatically reduces API requests by 70%, preventing 429 RPM/RPD limits
        const chunkSize = 70;
        const totalChunks = Math.ceil(translatableLines.length / chunkSize);
        const characterMap = new Map();
        const honorificMap = new Map();
        const relationshipMap = new Map();
        const explanations: string[] = [];

        console.info(`[SEQUENTIAL SUBTITLE CHUNKING] Starting sequential translation of ${totalChunks} subtitle chunks (size: ${chunkSize}).`);

        const chunkTasks = Array.from({ length: totalChunks }, (_, i) => {
          const chunkLines = translatableLines.slice(i * chunkSize, (i + 1) * chunkSize);
          return { index: i, chunkLines };
        });

        const results = [];
        let prevPairs: { src: string; tgt: string }[] = [];

        for (const task of chunkTasks) {
          const { index: i, chunkLines } = task;
          let chunkResult: any = {};

          const promptInput = chunkLines.map((line, idx) => ({ id: idx, text: line.text }));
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
            explanation: { type: Type.STRING },
            ...SHARED_DETECTION_SCHEMA_PROPERTIES
          };

          if (isFinalChunk) {
            schemaProps.storyInsight = { type: Type.STRING };
            schemaProps.plotSummaryUpdate = { type: Type.STRING };
          }

          const resMap = new Map<number, string>();

          try {
            const response = await generateContentWithRetry(ai, {
              model: modelToUse,
              contents: ctxBefore + "Dưới đây là danh sách các câu thoại trong tệp phụ đề (Phần " + (i + 1) + " trên " + totalChunks + "). Hãy dịch chính xác các câu thoại này sang ngôn ngữ đích, đảm bảo bối cảnh tự nhiên, nhất quán xưng hô và chuẩn xác thể loại:\n\n" + JSON.stringify(promptInput, null, 2) + ctxAfter,
              config: {
                systemInstruction: systemInstruction +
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

            const parsed = JSON.parse(response.text?.trim() || "{}");
            chunkResult = { ...parsed };
            const translations = Array.isArray(parsed.translations) ? parsed.translations : [];

            for (const item of translations) {
              const itemId = typeof item?.id === "number" ? item.id : parseInt(item?.id, 10);
              if (Number.isInteger(itemId) && itemId >= 0 && itemId < chunkLines.length &&
                  typeof item.translatedText === "string" && item.translatedText.trim()) {
                resMap.set(itemId, item.translatedText);
              }
            }

            if (resMap.size < chunkLines.length && translations.length === chunkLines.length) {
              const all1Based = translations.every((t: any, idx: number) => {
                const num = typeof t?.id === "number" ? t.id : parseInt(t?.id, 10);
                return num === idx + 1;
              });
              if (all1Based) {
                translations.forEach((t: any, idx: number) => {
                  if (t.translatedText && typeof t.translatedText === "string") {
                    resMap.set(idx, t.translatedText);
                  }
                });
              }
            }
          } catch (chunkErr: any) {
            console.warn(`[Subtitle Chunk Error] Chunk ${i + 1}/${totalChunks} encountered an error:`, chunkErr?.message || chunkErr);
          }

          // Ensure all lines have at least fallback text if any IDs were omitted
          for (let k = 0; k < chunkLines.length; k++) {
            if (!resMap.has(k)) {
              resMap.set(k, chunkLines[k].text);
            }
          }

          chunkResult.translations = Array.from(resMap.entries()).map(([id, translatedText]) => ({ id, translatedText }));
          prevPairs = chunkLines.slice(-4).map((l, k) => ({
            src: l.text,
            tgt: resMap.get(chunkLines.length - Math.min(4, chunkLines.length) + k) || l.text
          }));

          results.push({ index: i, chunkLines, chunkResult });

          if (i < totalChunks - 1) {
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
        }

        results.sort((a, b) => a.index - b.index);

        const subtitlePlotUpdates: string[] = [];
        for (const res of results) {
          const { chunkLines, chunkResult } = res;
          if (chunkResult.translations && Array.isArray(chunkResult.translations)) {
            chunkResult.translations.forEach((item: any) => {
              const idx = typeof item.id === "number" ? item.id : parseInt(item.id, 10);
              if (idx >= 0 && idx < chunkLines.length) {
                const origLine = chunkLines[idx];
                blocks[origLine.blockIndex].dialogueLines[origLine.lineIndex] = sanitizeTranslationOutput(item.translatedText, targetLang, bypassCensorship, novelGenre);
              }
            });
          }

          if (chunkResult.explanation && chunkResult.explanation.trim() && chunkResult.explanation.trim().toLowerCase() !== "ok") {
            explanations.push(chunkResult.explanation);
          }

          if (chunkResult.detectedCharacters && Array.isArray(chunkResult.detectedCharacters)) {
            chunkResult.detectedCharacters.forEach((item: any) => {
              if (item && item.original) {
                characterMap.set(item.original, {
                  ...item,
                  mapped: cleanNameOrPronounServer(item.mapped) || item.mapped,
                  role: cleanVietnameseRoleOrNote(item.role) || "Chưa rõ"
                });
              }
            });
          }

          if (chunkResult.detectedHonorifics && Array.isArray(chunkResult.detectedHonorifics)) {
            chunkResult.detectedHonorifics.forEach((item: any) => {
              if (item && item.original) honorificMap.set(item.original, item);
            });
          }

          if (chunkResult.detectedRelationships && Array.isArray(chunkResult.detectedRelationships)) {
            chunkResult.detectedRelationships.forEach((item: any) => {
              if (item && item.personA && item.personB && item.aToB) {
                const a = cleanNameOrPronounServer(item.personA);
                const b = cleanNameOrPronounServer(item.personB);
                const aToBClean = cleanNameOrPronounServer(item.aToB);
                const bToAClean = item.bToA ? cleanNameOrPronounServer(item.bToA) : undefined;
                if (!a || !b) return;
                const lowerA = a.toLowerCase();
                const lowerB = b.toLowerCase();
                const pairKey = lowerA < lowerB ? `${lowerA}#_#${lowerB}` : `${lowerB}#_#${lowerA}`;
                const cleanContext = cleanVietnameseRoleOrNote(item.context);
                const cleanNote = cleanVietnameseRoleOrNote(item.note);
                if (relationshipMap.has(pairKey)) {
                  const existing = relationshipMap.get(pairKey);
                  const isSameDir = cleanNameOrPronounServer(existing.personA).toLowerCase() === lowerA;
                  if (isSameDir) {
                    relationshipMap.set(pairKey, {
                      ...existing, personA: a, personB: b,
                      aToB: aToBClean || existing.aToB,
                      bToA: bToAClean || existing.bToA,
                      context: cleanContext || existing.context,
                      note: existing.note ? (cleanNote ? `${existing.note}; ${cleanNote}` : existing.note) : cleanNote
                    });
                  } else {
                    relationshipMap.set(pairKey, {
                      ...existing,
                      aToB: existing.aToB || bToAClean,
                      bToA: existing.bToA || aToBClean,
                      context: cleanContext || existing.context,
                      note: existing.note ? (cleanNote ? `${existing.note}; ${cleanNote}` : existing.note) : cleanNote
                    });
                  }
                } else {
                  relationshipMap.set(pairKey, {
                    ...item, personA: a, personB: b, aToB: aToBClean, bToA: bToAClean,
                    context: cleanContext || item.context || "Hội thoại",
                    note: cleanNote || item.note
                  });
                }
              }
            });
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

        finalTranslatedText = reconstructSubtitles(blocks, preamble);
        finalExplanation = explanations.length > 0
          ? explanations.join("; ")
          : "Đã dịch mượt mà lời thoại phụ đề song song, giữ nguyên gốc timeline tuyệt đối không lệch một giây.";
        finalDetectedCharacters = Array.from(characterMap.values());
        finalDetectedHonorifics = Array.from(honorificMap.values());
        finalDetectedRelationships = deduplicateRelationshipsServer(Array.from(relationshipMap.values()));
      }
    } else if (isLongText && normalizedText.length > 14000) {
      const rawParagraphs = normalizedText.split("\n");
      if (rawParagraphs.length > 3) {
        usedChunking = true;
        const chunks: string[] = [];
        let currentChunk: string[] = [];
        let currentLen = 0;

        for (const p of rawParagraphs) {
          if (currentLen + p.length > 10000 && currentChunk.length > 0) {
            chunks.push(currentChunk.join("\n"));
            currentChunk = [p];
            currentLen = p.length;
          } else {
            currentChunk.push(p);
            currentLen += p.length + 1;
          }
        }
        if (currentChunk.length > 0) chunks.push(currentChunk.join("\n"));

        console.info("[SEQUENTIAL CHUNKING] Starting sequential translation of " + chunks.length + " long text chunks.");

        const results = [];

        for (let i = 0; i < chunks.length; i++) {
          const chunkTextVal = chunks[i];
          const previousContext = i > 0 ? chunks[i - 1].slice(-500) : "";
          const prevTranslatedTail = i > 0 ? String(results[i - 1]?.chunkResult?.translatedText || "").slice(-500) : "";
          const promptContent = previousContext
            ? `[NGỮ CẢNH ĐOẠN TRƯỚC ĐÓ - CHỈ ĐỌC ĐỂ BẮT MẠCH XƯNG HÔ VÀ GIỮ GIỌNG VĂN, TUYỆT ĐỐI KHÔNG DỊCH]:\nBản gốc: "...${previousContext}"\nBản dịch đã có: "...${prevTranslatedTail}"\n\n[PHẦN VĂN BẢN CHÍNH BẮT BUỘC PHẢI DỊCH] (Phần ${i + 1} trên ${chunks.length}):\n${chunkTextVal}`
            : `Văn bản gốc (Phần ${i + 1} trên ${chunks.length}):\n\n${chunkTextVal}`;

          let chunkInstruction = systemInstruction +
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
              systemInstruction: chunkInstruction,
              temperature: dynamicTemp,
                    responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  translatedText: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  ...SHARED_DETECTION_SCHEMA_PROPERTIES,
                  storyInsight: { type: Type.STRING, description: "Bài học nhân sinh hoặc triết lý sâu sắc rút ra từ câu chuyện vừa dịch." },
                  plotSummaryUpdate: { type: Type.STRING, description: "Tóm tắt ngắn gọn 1-2 câu về sự kiện then chốt vừa diễn ra trong phân đoạn này." }
                },
                required: ["translatedText"]
              }
            }
          });

          const chunkResult = JSON.parse(response.text?.trim() || "{}");
          results.push({ index: i, chunkResult, chunkTextVal });

          if (i < chunks.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 1500));
          }
        }

        results.sort((a, b) => a.index - b.index);

        const characterMap = new Map();
        const honorificMap = new Map();
        const relationshipMap = new Map();
        const explanations: string[] = [];
        const longTextPlotUpdates: string[] = [];

        const translatedChunks = results.map((res) => {
          const { chunkResult, chunkTextVal } = res;
          if (chunkResult.explanation && chunkResult.explanation.trim() && chunkResult.explanation.trim().toLowerCase() !== "ok") {
            explanations.push(chunkResult.explanation);
          }
          if (chunkResult.detectedCharacters && Array.isArray(chunkResult.detectedCharacters)) {
            chunkResult.detectedCharacters.forEach((item: any) => {
              if (item && item.original) {
                characterMap.set(item.original, {
                  ...item,
                  mapped: cleanNameOrPronounServer(item.mapped) || item.mapped,
                  role: cleanVietnameseRoleOrNote(item.role) || "Chưa rõ"
                });
              }
            });
          }
          if (chunkResult.detectedHonorifics && Array.isArray(chunkResult.detectedHonorifics)) {
            chunkResult.detectedHonorifics.forEach((item: any) => {
              if (item && item.original) honorificMap.set(item.original, item);
            });
          }
          if (chunkResult.detectedRelationships && Array.isArray(chunkResult.detectedRelationships)) {
            chunkResult.detectedRelationships.forEach((item: any) => {
              if (item && item.personA && item.personB && item.aToB) {
                const a = cleanNameOrPronounServer(item.personA);
                const b = cleanNameOrPronounServer(item.personB);
                const aToBClean = cleanNameOrPronounServer(item.aToB);
                const bToAClean = item.bToA ? cleanNameOrPronounServer(item.bToA) : undefined;
                if (!a || !b) return;
                const lowerA = a.toLowerCase();
                const lowerB = b.toLowerCase();
                const pairKey = lowerA < lowerB ? `${lowerA}#_#${lowerB}` : `${lowerB}#_#${lowerA}`;
                const cleanContext = cleanVietnameseRoleOrNote(item.context);
                const cleanNote = cleanVietnameseRoleOrNote(item.note);
                if (relationshipMap.has(pairKey)) {
                  const existing = relationshipMap.get(pairKey);
                  const isSameDir = cleanNameOrPronounServer(existing.personA).toLowerCase() === lowerA;
                  if (isSameDir) {
                    relationshipMap.set(pairKey, {
                      ...existing, personA: a, personB: b,
                      aToB: aToBClean || existing.aToB,
                      bToA: bToAClean || existing.bToA,
                      context: cleanContext || existing.context,
                      note: existing.note ? (cleanNote ? `${existing.note}; ${cleanNote}` : existing.note) : cleanNote
                    });
                  } else {
                    relationshipMap.set(pairKey, {
                      ...existing,
                      aToB: existing.aToB || bToAClean,
                      bToA: existing.bToA || aToBClean,
                      context: cleanContext || existing.context,
                      note: existing.note ? (cleanNote ? `${existing.note}; ${cleanNote}` : existing.note) : cleanNote
                    });
                  }
                } else {
                  relationshipMap.set(pairKey, {
                    ...item, personA: a, personB: b, aToB: aToBClean, bToA: bToAClean,
                    context: cleanContext || item.context || "Hội thoại",
                    note: cleanNote || item.note
                  });
                }
              }
            });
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

          if (chunkResult.translatedText && chunkResult.translatedText.trim()) {
            return chunkResult.translatedText.trim();
          } else {
            return chunkTextVal;
          }
        });

        if (longTextPlotUpdates.length > 0) {
          finalPlotSummaryUpdate = longTextPlotUpdates.slice(0, 3).join(" ");
        }

        finalTranslatedText = translatedChunks.join("\n\n");
        finalExplanation = explanations.length > 0
          ? explanations.join("; ")
          : `Đã dịch hoàn thiện song song chương truyện dài ${chunks.length} phần để tối ưu thời gian phản hồi.`;
        finalDetectedCharacters = Array.from(characterMap.values());
        finalDetectedHonorifics = Array.from(honorificMap.values());
        finalDetectedRelationships = deduplicateRelationshipsServer(Array.from(relationshipMap.values()));
      }
    }

    if (!usedChunking) {
      const response = await generateContentWithRetry(ai, {
        model: getHealthyModel(),
        contents: `Văn bản gốc: "${text}"`,
        config: {
          systemInstruction: systemInstruction,
          temperature: dynamicTemp,
                    responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translatedText: { type: Type.STRING, description: "The translated output string matching the specific style configured." },
              explanation: { type: Type.STRING, description: "A short, engaging analysis on the translation choices and slang explanation." },
              ...SHARED_DETECTION_SCHEMA_PROPERTIES,
              storyInsight: { type: Type.STRING, description: "Bài học nhân sinh hoặc triết lý sâu sắc rút ra từ câu chuyện vừa dịch." },
              plotSummaryUpdate: { type: Type.STRING, description: "Tóm tắt ngắn gọn 1-2 câu về sự kiện then chốt vừa diễn ra trong phân đoạn này." }
            },
            required: ["translatedText"]
          }
        }
      });

      const result = JSON.parse(response.text?.trim() || "{}");
      finalTranslatedText = result.translatedText || "";
      finalExplanation = result.explanation || "";
      finalDetectedCharacters = result.detectedCharacters || [];
      finalDetectedHonorifics = result.detectedHonorifics || [];
      finalDetectedRelationships = result.detectedRelationships || [];
      finalStoryInsight = result.storyInsight || "";
      finalPlotSummaryUpdate = result.plotSummaryUpdate || "";
    }

    finalTranslatedText = sanitizeTranslationOutput(finalTranslatedText, targetLang, bypassCensorship, novelGenre, style);

    finalDetectedCharacters = (finalDetectedCharacters || []).map((c: any) => ({
      ...c,
      mapped: cleanNameOrPronounServer(c.mapped) || c.mapped,
      role: cleanVietnameseRoleOrNote(c.role) || "Chưa rõ"
    }));

    finalDetectedRelationships = deduplicateRelationshipsServer(finalDetectedRelationships || []);

    translationCache.set(cacheKey, {
      translatedText: finalTranslatedText,
      explanation: finalExplanation,
      detectedCharacters: finalDetectedCharacters,
      detectedHonorifics: finalDetectedHonorifics,
      detectedRelationships: finalDetectedRelationships,
      storyInsight: finalStoryInsight || "",
      plotSummaryUpdate: finalPlotSummaryUpdate || "",
      timestamp: Date.now()
    });

    if (translationCache.size > 150) {
      const firstKey = translationCache.keys().next().value;
      if (firstKey !== undefined) translationCache.delete(firstKey);
    }

    res.json({
      status: "success",
      translatedText: finalTranslatedText,
      explanation: finalExplanation,
      detectedCharacters: finalDetectedCharacters,
      detectedHonorifics: finalDetectedHonorifics,
      detectedRelationships: finalDetectedRelationships,
      storyInsight: finalStoryInsight || "",
      plotSummaryUpdate: finalPlotSummaryUpdate || ""
    });

  } catch (error: any) {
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
  const isHmrDisabled = process.env.DISABLE_HMR === "true";

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: isHmrDisabled ? false : undefined,
        watch: isHmrDisabled ? null : {},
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

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running at http://0.0.0.0:${PORT}`);
  });

  server.on("error", (err: any) => {
    console.error(`[SERVER LISTEN ERROR] Port ${PORT} error:`, err);
  });
}

startServer();