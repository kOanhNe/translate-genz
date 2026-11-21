import React from "react";
import { ApiLog } from "../types";

export interface ApiMonitorProps {
  apiLogs: ApiLog[];
  apiMonitorStatus: "stable" | "busy" | "rate_limited";
}

export const ApiMonitor: React.FC<ApiMonitorProps> = React.memo(({ apiLogs, apiMonitorStatus }) => {
  return (
    <div className="api-monitor" id="api-monitor-container">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-3 h-3 rounded-full relative flex items-center justify-center ${
              apiMonitorStatus === "stable"
                ? "bg-emerald-500"
                : apiMonitorStatus === "rate_limited"
                  ? "bg-amber-500"
                  : "bg-rose-500"
            }`}
          >
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                apiMonitorStatus === "stable"
                  ? "bg-emerald-400"
                  : apiMonitorStatus === "rate_limited"
                    ? "bg-amber-400"
                    : "bg-rose-400"
              }`}
            />
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
              Giám Sát API Thời Gian Thực (API Real-time Monitor)
            </span>
            <p className="text-[10px]">
              Giám sát các phản hồi và tình trạng tải của server thời gian thực
            </p>
          </div>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono bg-[var(--surface-raised)] px-3 py-1.5 rounded-lg border border-[var(--border)]">
            <div>
              Kênh truyền: <span className="text-[var(--accent)] font-bold">Dual-Model REST</span>
            </div>
            <div>
              Lưu lượng: <span className="text-[var(--accent)] font-bold">{apiLogs.length} req</span>
            </div>
            <div>
              Tình trạng:{" "}
              <span
                className={`font-bold ${
                  apiMonitorStatus === "stable"
                    ? "text-emerald-400"
                    : apiMonitorStatus === "rate_limited"
                      ? "text-amber-400"
                      : "text-rose-400"
                }`}
              >
                {apiMonitorStatus === "stable"
                  ? "ỔN ĐỊNH"
                  : apiMonitorStatus === "rate_limited"
                    ? "GIỚI HẠN QUOTA"
                    : "QUÁ TẢI"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Feed of active API requests */}
      <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2">
        {apiLogs.slice(0, 3).map((log) => (
          <div
            key={log.id}
            className={`p-2 rounded-lg border text-[11px] flex items-center justify-between gap-3 font-mono transition-all duration-300 animate-fadeIn ${
              log.type === "success"
                ? "bg-emerald-950/20 border-emerald-900/40 text-emerald-300/90"
                : log.type === "warn"
                  ? "bg-amber-950/30 border-amber-900/40 text-amber-300/90"
                  : log.type === "info"
                    ? "bg-sky-950/30 border-sky-900/40 text-sky-300/90"
                    : "bg-rose-950/20 border-rose-900/40 text-rose-300/90"
            }`}
          >
            <div className="flex items-center gap-1.5 truncate">
              <span className="text-[9px] text-[var(--muted)] shrink-0">{log.timestamp}</span>
              <span className="font-bold shrink-0">{log.endpoint}</span>
              <span className="truncate opacity-80">{log.message}</span>
            </div>
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                log.type === "success"
                  ? "bg-emerald-900/40 text-emerald-400 border border-emerald-800/40"
                  : log.type === "warn"
                    ? "bg-amber-900/40 text-amber-400 border border-amber-850"
                    : log.type === "info"
                      ? "bg-sky-900/40 text-sky-400 border border-sky-800/40"
                      : "bg-rose-900/40 text-rose-400 border border-rose-800/40"
              }`}
            >
              {log.status}
            </span>
          </div>
        ))}
        {apiLogs.length === 0 && (
          <div className="col-span-full py-2.5 text-center text-xs italic">
            Chưa có giao dịch API nào phát sinh. Bắt đầu dịch để quan sát tín hiệu thời gian thực...
          </div>
        )}
      </div>
    </div>
  );
});

ApiMonitor.displayName = "ApiMonitor";
