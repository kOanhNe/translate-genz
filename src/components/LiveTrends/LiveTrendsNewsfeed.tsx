import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Globe,
  RefreshCw,
  Sparkles,
  Flame,
  Search,
  ExternalLink,
  Copy,
  Check,
  TrendingUp,
  Clock,
  Send,
  Zap,
  Info
} from "lucide-react";
import type { LiveTrendItem, LiveTrendsResponse, StyleType } from "../../types.ts";
import { parseJsonResponse } from "../../utils/safeJson";

export interface LiveTrendsNewsfeedProps {
  onSelectTrendForTranslation?: (sampleText: string, style?: StyleType) => void;
  onAddApiLog?: (endpoint: string, status: number | string, message: string, type: "success" | "warn" | "error") => void;
}

export const LiveTrendsNewsfeed: React.FC<LiveTrendsNewsfeedProps> = React.memo(({
  onSelectTrendForTranslation,
  onAddApiLog,
}) => {
  const [trends, setTrends] = useState<LiveTrendItem[]>([]);
  const [groundingSources, setGroundingSources] = useState<{ title: string; url: string }[]>([]);
  const [sourceType, setSourceType] = useState<"google_search" | "curated_fallback">("curated_fallback");
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchTrends = useCallback(async (force = false) => {
    setIsLoading(true);
    try {
      if (force && onAddApiLog) {
        onAddApiLog("Google Search", "FETCH", "[Google Search Grounding] Đang truy vấn Google Search để tìm kiếm các slang thịnh hành 24h qua...", "warn");
      }
      const response = await fetch(`/api/trends/live${force ? "?force=true" : ""}`, {
        credentials: "same-origin",
        headers: { Accept: "application/json" }
      });
      const data = await parseJsonResponse<LiveTrendsResponse>(response);

      if (data.status === "success" && Array.isArray(data.trends)) {
        setTrends(data.trends);
        setSourceType(data.sourceType);
        setLastUpdated(data.lastUpdated);
        if (Array.isArray(data.groundingSources)) {
          setGroundingSources(data.groundingSources);
        }
        if (onAddApiLog) {
          onAddApiLog(
            "Google Search",
            "200",
            `[Bảng Tin Trend Nhập Khẩu] Đã nạp ${data.trends.length} từ lóng mới nhất (${data.sourceType === "google_search" ? "Google Search trực tiếp" : "Kho dữ liệu kiểm duyệt"}).`,
            "success"
          );
        }
      }
    } catch (err: any) {
      console.error("Lỗi tải bảng tin trend:", err);
      if (onAddApiLog) {
        onAddApiLog("Google Search", "ERROR", `[Bảng Tin Trend] Lỗi nạp dữ liệu: ${err?.message || err}`, "error");
      }
    } finally {
      setIsLoading(false);
    }
  }, [onAddApiLog]);

  useEffect(() => {
    fetchTrends(false);
  }, [fetchTrends]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredTrends = useMemo(() => {
    return trends.filter((item) => {
      const matchSearch =
        item.term.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.vietnameseMeaning.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.exampleSentence.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.origin.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchSearch) return false;

      if (selectedCategory === "all") return true;
      if (selectedCategory === "import") return item.type === "import";
      if (selectedCategory === "threads") return item.type === "threads";
      if (selectedCategory === "tiktok") return item.type === "tiktok";
      if (selectedCategory === "hot") return item.metaScore >= 95;
      return true;
    });
  }, [trends, searchQuery, selectedCategory]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-purple-950/70 via-indigo-950/60 to-slate-900/80 border border-purple-500/30 p-6 shadow-xl backdrop-blur-md">
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-48 h-48 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">
                <Globe className="w-3.5 h-3.5 text-purple-400" />
                Google Search Grounding
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-950/60 text-emerald-400 border border-emerald-500/40">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                Live 24h Meta
              </span>
              {sourceType === "google_search" ? (
                <span className="text-[10px] text-cyan-400 bg-cyan-950/50 border border-cyan-800 px-2 py-0.5 rounded">
                  ⚡ Dữ liệu trực tiếp từ Google Search
                </span>
              ) : (
                <span className="text-[10px] text-amber-400 bg-amber-950/50 border border-amber-800 px-2 py-0.5 rounded">
                  ✨ Dữ liệu kiểm duyệt 24h
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2 font-display">
              <Zap className="w-6 h-6 text-amber-400 fill-amber-400" />
              <span>Bảng Tin &ldquo;Trend Nhập Khẩu&rdquo; — Chống Out Meta</span>
            </h2>

            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              Tự động cập nhật những từ lóng, cụm từ tiếng Anh chuyển hóa (&ldquo;nhập khẩu&rdquo;) và các câu thoại
              gây bão trên TikTok, Threads & Facebook trong 24 giờ qua. Giúp bạn dịch thoát ý, hợp thời và không bao giờ bị tối cổ!
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => fetchTrends(true)}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-purple-900/40 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin text-purple-200" : ""}`} />
              <span>{isLoading ? "Đang quét Google Search..." : "Làm mới 24h (Google)"}</span>
            </button>
            {lastUpdated && (
              <span className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                <Clock className="w-3 h-3 text-slate-500" />
                {new Date(lastUpdated).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800/80">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {[
            { id: "all", label: "Tất cả", icon: Sparkles },
            { id: "import", label: "Trend Nhập Khẩu 🌍", icon: Globe },
            { id: "threads", label: "Threads & Cà Khịa 🧵", icon: Flame },
            { id: "hot", label: "Top Hot 24h 🔥", icon: TrendingUp },
          ].map((cat) => {
            const isSelected = selectedCategory === cat.id;
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer border ${
                  isSelected
                    ? "bg-purple-600 text-white border-purple-500 shadow-sm"
                    : "bg-slate-800/60 text-slate-400 border-slate-700/60 hover:text-slate-200 hover:bg-slate-800"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[200px] sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm kiếm trend, nghĩa, ví dụ..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950/60 border border-slate-800 focus:border-purple-500/80 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:ring-1 focus:ring-purple-500"
          />
        </div>
      </div>

      {/* Grid of Trend Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTrends.map((trend) => {
          const isCopied = copiedId === trend.id;
          return (
            <div
              key={trend.id}
              className="bg-slate-900/50 hover:bg-slate-900/80 rounded-xl border border-slate-800/80 hover:border-purple-500/50 transition-all p-4.5 flex flex-col justify-between group shadow-md hover:shadow-purple-950/20"
            >
              <div className="space-y-3">
                {/* Card Top: Badges */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-950/70 text-purple-300 border border-purple-800/60">
                    {trend.typeLabel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-950/50 border border-amber-900/60 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                      <Flame className="w-2.5 h-2.5" />
                      {trend.metaScore}%
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                      {trend.freshnessTag}
                    </span>
                  </div>
                </div>

                {/* Term */}
                <div>
                  <h3 className="text-base font-extrabold text-white group-hover:text-pink-300 transition-colors font-display">
                    {trend.term}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {trend.vietnameseMeaning}
                  </p>
                </div>

                {/* Origin / Context */}
                <div className="text-[11px] bg-slate-950/50 p-2.5 rounded-lg border border-slate-850/80 space-y-1">
                  <div className="text-slate-400">
                    <span className="font-semibold text-slate-300">Xuất xứ: </span>
                    {trend.origin}
                  </div>
                  <div className="text-slate-400">
                    <span className="font-semibold text-slate-300">Ngữ cảnh: </span>
                    {trend.contextOfUse}
                  </div>
                </div>

                {/* Example sentence */}
                <div className="text-xs bg-purple-950/25 border border-purple-900/40 rounded-lg p-2.5 text-purple-200 italic relative">
                  <span className="text-purple-400 font-bold not-italic text-[10px] block mb-0.5">
                    💬 Ví dụ áp dụng câu thoại:
                  </span>
                  &ldquo;{trend.exampleSentence}&rdquo;
                </div>
              </div>

              {/* Actions */}
              <div className="mt-4 pt-3 border-t border-slate-800/60 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(trend.id, trend.exampleSentence)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-750 text-slate-300 hover:text-white text-[11px] font-medium transition-all flex items-center gap-1 cursor-pointer"
                  title="Sao chép ví dụ"
                >
                  {isCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{isCopied ? "Đã chép" : "Sao chép"}</span>
                </button>

                {onSelectTrendForTranslation && (
                  <button
                    type="button"
                    onClick={() => {
                      const textToTranslate = trend.sampleSourceText || trend.exampleSentence;
                      onSelectTrendForTranslation(textToTranslate, "genz");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-purple-600/30 hover:bg-purple-600 border border-purple-500/50 hover:border-purple-400 text-purple-200 hover:text-white text-[11px] font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                    title="Nạp câu này vào khung dịch để trải nghiệm"
                  >
                    <Send className="w-3 h-3" />
                    <span>Thử dịch ngay</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filteredTrends.length === 0 && (
        <div className="p-8 text-center bg-slate-900/30 rounded-2xl border border-slate-800 text-slate-400 space-y-2">
          <Info className="w-6 h-6 mx-auto text-slate-500" />
          <p className="text-sm font-semibold">Không tìm thấy trend nào phù hợp với từ khóa &ldquo;{searchQuery}&rdquo;</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSelectedCategory("all");
            }}
            className="text-xs text-purple-400 hover:underline cursor-pointer"
          >
            Xóa bộ lọc để xem toàn bộ bảng tin
          </button>
        </div>
      )}

      {/* Grounding Citations Footer */}
      {groundingSources.length > 0 && (
        <div className="bg-slate-950/40 rounded-xl border border-slate-800/80 p-4 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 text-slate-400 font-semibold text-[11px] uppercase tracking-wider">
            <ExternalLink className="w-3.5 h-3.5 text-purple-400" />
            <span>Nguồn tin đối chiếu Google Search Grounding:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {groundingSources.map((source, idx) => (
              <a
                key={`src-${idx}`}
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900/80 hover:bg-purple-950/40 border border-slate-800 hover:border-purple-500/40 text-slate-300 hover:text-purple-300 text-[11px] transition-all"
              >
                <span>{source.title || source.url}</span>
                <ExternalLink className="w-2.5 h-2.5 text-slate-500" />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});

LiveTrendsNewsfeed.displayName = "LiveTrendsNewsfeed";
