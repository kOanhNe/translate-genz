import React from "react";
import { Languages, Users, Keyboard, Brain, Zap } from "lucide-react";

export interface HeaderProps {
  onOpenShortcuts?: () => void;
}

export const Header: React.FC<HeaderProps> = React.memo(({ onOpenShortcuts }) => {
  return (
    <header
      className="border-b border-slate-800/80 bg-slate-950/50 backdrop-blur-md sticky top-0 z-50 transition-all duration-300"
      id="header-nav"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 via-indigo-500 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/15 animate-pulse">
            <Languages className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-slate-100 to-purple-400 font-display">
                VietTrend Translate
              </span>
              <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-purple-500/25 border border-purple-500/40 text-purple-300 font-mono">
                PRO
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Trình dịch chuyên nghiệp lồng giải nghĩa Hot Trend Việt, Mỹ, Trung
            </p>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-6 text-sm text-slate-400">
          <a href="#translator-studio" className="hover:text-slate-200 transition-colors">
            Dịch Thuật Văn Phong
          </a>
          <a
            href="#translator-studio"
            className="hover:text-pink-300 transition-colors flex items-center gap-1.5 text-pink-400/90 font-medium"
          >
            <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
            <span>Trend Nhập Khẩu 24h</span>
          </a>
          <a
            href="#character-memory-panel"
            className="hover:text-slate-200 transition-colors flex items-center gap-1.5"
          >
            <Users className="w-4 h-4 text-purple-400" />
            <span>Quản Lý Nhân Vật</span>
          </a>
          <a
            href="#story-memory-section"
            className="hover:text-slate-200 transition-colors flex items-center gap-1.5"
          >
            <Brain className="w-4 h-4 text-indigo-400" />
            <span>Bộ Nhớ Cốt Truyện</span>
          </a>
        </div>

        <div className="flex items-center gap-3">
          {onOpenShortcuts && (
            <button
              onClick={onOpenShortcuts}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/60 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Xem danh sách phím tắt (Alt + K)"
            >
              <Keyboard className="w-3.5 h-3.5 text-purple-400" />
              <span className="hidden sm:inline font-mono">Alt + K</span>
            </button>
          )}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800/80 border border-slate-700/60 text-xs text-slate-300 font-mono">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-ping" />
            <span>Gemini AI Active</span>
          </div>
        </div>
      </div>
    </header>
  );
});

Header.displayName = "Header";
