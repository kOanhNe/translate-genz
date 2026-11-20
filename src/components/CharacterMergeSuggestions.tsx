import React, { useMemo, useState } from "react";
import { CharacterName, memoryKey } from "../types";
import { Sparkles, Merge, Check, X, ArrowRight, Zap, Layers, Undo2 } from "lucide-react";

export interface CharacterMergeSuggestion {
  id: string;
  charA: CharacterName;
  charB: CharacterName;
  reason: string;
  matchScore: number;
  suggestedMapped: string;
  suggestedRole: string;
}

function normalizeStr(s: string): string {
  return memoryKey(s);
}

function stripPunctuationAndSpaces(s: string): string {
  return (s || "").trim().toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function levenshtein(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    let minimum = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(above + 1, row[j - 1] + 1, diagonal + Number(a[i - 1] !== b[j - 1]));
      diagonal = above;
      minimum = Math.min(minimum, row[j]);
    }
    if (minimum > 2) return 3;
  }
  return row[b.length];
}

export function detectMergeSuggestions(
  characterNames: CharacterName[],
  dismissedPairIds: Set<string> = new Set()
): CharacterMergeSuggestion[] {
  const suggestions: CharacterMergeSuggestion[] = [];
  const len = characterNames.length;
  const indexed = characterNames.map((person) => ({
    original: normalizeStr(person.original),
    mapped: normalizeStr(person.mapped),
    stripped: stripPunctuationAndSpaces(person.original),
    aliases: new Set((person.aliases || []).map(normalizeStr))
  }));

  for (let i = 0; i < len; i++) {
    for (let j = i + 1; j < len; j++) {
      const charA = characterNames[i];
      const charB = characterNames[j];

      if (!charA.original || !charB.original) continue;

      const a = indexed[i];
      const b = indexed[j];
      const normOrigA = a.original;
      const normOrigB = b.original;
      const normMappedA = a.mapped;
      const normMappedB = b.mapped;

      const pairId = [normOrigA, normOrigB].sort().join("::");
      if (dismissedPairIds.has(pairId)) continue;

      let matched = false;
      let reason = "";
      let matchScore = 0;

      // 1. Exact normalized original name match but different mapped or role
      if (normOrigA === normOrigB && (normMappedA !== normMappedB || (charA.role || "") !== (charB.role || ""))) {
        matched = true;
        reason = "Trùng khớp 100% tên gốc (Tên dịch / vai trò khác nhau)";
        matchScore = 100;
      }
      // 2. Stripped punctuation/spaces match
      else if (a.aliases.has(normOrigB) || b.aliases.has(normOrigA)) {
        matched = true;
        reason = "Tên gốc đã được lưu làm biệt danh của nhân vật kia";
        matchScore = 98;
      }
      else if (a.stripped === b.stripped && a.stripped.length > 0) {
        matched = true;
        reason = "Tên gốc tương đồng khi bỏ dấu câu & khoảng trắng";
        matchScore = 95;
      }
      // 3. Same mapped name but different original name
      else if (normMappedA === normMappedB && normMappedA.length > 1 && normOrigA !== normOrigB) {
        matched = true;
        reason = `Trùng tên dịch ("${charA.mapped}") nhưng tên gốc viết khác nhau`;
        matchScore = 90;
      }
      // 4. Fuzzy Levenshtein match or Substring containment
      else {
        const dist = levenshtein(normOrigA, normOrigB);
        const minLen = Math.min(normOrigA.length, normOrigB.length);
        const maxLen = Math.max(normOrigA.length, normOrigB.length);

        if (maxLen >= 3 && dist === 1) {
          matched = true;
          reason = `Tên gốc chỉ khác nhau 1 ký tự (${charA.original} ↔ ${charB.original})`;
          matchScore = 85;
        } else if (maxLen >= 5 && dist === 2) {
          matched = true;
          reason = `Tên gốc khác nhau 2 ký tự (${charA.original} ↔ ${charB.original})`;
          matchScore = 75;
        } else if (minLen >= 2 && (normOrigA.includes(normOrigB) || normOrigB.includes(normOrigA))) {
          matched = true;
          reason = `Tên gốc chứa chuỗi của nhau (${charA.original} ⊂ ${charB.original})`;
          matchScore = 80;
        }
      }

      if (matched) {
        let suggestedMapped = charA.mapped;
        if (
          charB.mappedManuallyEdited ||
          (!charA.mappedManuallyEdited && (charB.mapped || "").length > (charA.mapped || "").length)
        ) {
          suggestedMapped = charB.mapped;
        }

        const roleA = (charA.role || "").trim();
        const roleB = (charB.role || "").trim();
        let suggestedRole = roleA;
        if (roleA && roleB && roleA !== roleB && roleA !== "Chưa rõ" && roleB !== "Chưa rõ") {
          suggestedRole = `${roleA} / ${roleB}`;
        } else if (!roleA || roleA === "Chưa rõ") {
          suggestedRole = roleB || "Chưa rõ";
        }

        suggestions.push({
          id: pairId,
          charA,
          charB,
          reason,
          matchScore,
          suggestedMapped,
          suggestedRole,
        });
      }
    }
  }

  return suggestions.sort((a, b) => b.matchScore - a.matchScore);
}

interface Props {
  characterNames: CharacterName[];
  onMerge: (keptCharacter: CharacterName, removedOriginal: string) => void;
  onMergeAll: (merges: { keptCharacter: CharacterName; removedOriginal: string }[]) => void;
  onUndo?: () => void;
  canUndo?: boolean;
  lastMergeDesc?: string | null;
  showEmpty?: boolean;
}

export const CharacterMergeSuggestions: React.FC<Props> = ({
  characterNames,
  onMerge,
  onMergeAll,
  onUndo,
  canUndo = false,
  lastMergeDesc = null,
  showEmpty = false,
}) => {
  const [dismissedPairIds, setDismissedPairIds] = useState<Set<string>>(new Set());
  const [isExpanded, setIsExpanded] = useState<boolean>(true);

  const suggestions = useMemo(() => detectMergeSuggestions(characterNames, dismissedPairIds), [characterNames, dismissedPairIds]);

  if (suggestions.length === 0) {
    return showEmpty ? <div className="py-3 text-sm text-slate-300">
      <p>Chưa thấy tên nào cần kiểm tra.</p>
      {canUndo && <button type="button" className="underline" onClick={onUndo}>Hoàn tác lần gộp vừa rồi</button>}
    </div> : null;
  }

  const handleDismiss = (id: string) => {
    setDismissedPairIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const handleBatchMergeAll = () => {
    const mergeOps: { keptCharacter: CharacterName; removedOriginal: string }[] = [];
    const processedOriginals = new Set<string>();

    for (const sug of suggestions) {
      if (processedOriginals.has(sug.charA.original) || processedOriginals.has(sug.charB.original)) {
        continue;
      }

      // Pick charA as main target with smart merged mapped & role
      const mergedChar: CharacterName = {
        ...sug.charA,
        mapped: sug.suggestedMapped,
        role: sug.suggestedRole,
        manuallyEdited: true,
        mappedManuallyEdited: sug.charA.mappedManuallyEdited || sug.charB.mappedManuallyEdited,
      };

      mergeOps.push({
        keptCharacter: mergedChar,
        removedOriginal: sug.charB.original,
      });

      processedOriginals.add(sug.charB.original);
      processedOriginals.add(sug.charA.original);
    }

    if (mergeOps.length > 0) {
      onMergeAll(mergeOps);
    }
  };

  return (
    <div className="bg-gradient-to-r from-amber-950/40 via-purple-950/30 to-slate-900/60 border border-amber-500/40 rounded-xl p-3.5 space-y-3 shadow-xl animate-fadeIn">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-900/40 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-amber-500/20 text-amber-300 rounded-lg border border-amber-500/30 animate-pulse">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-amber-200 uppercase tracking-wider">
                Gợi Ý Hợp Nhất Nhân Vật Tự Động
              </span>
              <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded-full">
                {suggestions.length} gợi ý
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Phát hiện tên gốc hoặc tên dịch tương tự nhau trong cơ sở dữ liệu.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {canUndo && onUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-950/70 hover:bg-rose-900/90 border border-rose-600/60 text-rose-200 text-xs font-extrabold rounded-lg shadow-md transition-all cursor-pointer active:scale-95"
              title={lastMergeDesc ? `Hoàn tác thao tác: ${lastMergeDesc}` : "Hoàn tác hợp nhất nhân vật vừa thực hiện"}
            >
              <Undo2 className="w-3.5 h-3.5 text-rose-300" />
              <span>Hoàn Tác (Undo) ↺</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleBatchMergeAll}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black rounded-lg shadow-md transition-all cursor-pointer active:scale-95"
          >
            <Zap className="w-3.5 h-3.5 fill-current" />
            <span>Hợp Nhất Tất Cả ({suggestions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-slate-400 hover:text-slate-200 text-xs font-semibold px-2 py-1 rounded hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isExpanded ? "Thu gọn" : "Mở rộng"}
          </button>
        </div>
      </div>

      {/* Suggestions List */}
      {isExpanded && (
        <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
          {suggestions.map((sug) => (
            <div
              key={sug.id}
              className="p-3 bg-slate-950/80 border border-amber-900/30 rounded-lg text-xs space-y-2.5 hover:border-amber-500/40 transition-all"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-850 pb-2">
                <span className="text-[10px] text-amber-400 font-bold bg-amber-950/60 px-2 py-0.5 rounded border border-amber-900/50 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  {sug.reason}
                </span>

                <span className="text-[10px] text-slate-400 font-mono">
                  Mức tương đồng: <strong className="text-emerald-400">{sug.matchScore}%</strong>
                </span>
              </div>

              {/* Side by side comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {/* Entry A */}
                <div className="p-2.5 bg-slate-900/70 border border-slate-800 rounded-lg space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="font-semibold text-purple-300">Nhân vật A</span>
                    {sug.charA.source && (
                      <span className="bg-slate-800 px-1.5 py-0.2 rounded text-[9px] uppercase">
                        {sug.charA.source}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-purple-200 font-bold bg-purple-950/60 px-2 py-0.5 rounded border border-purple-900/40">
                      {sug.charA.original}
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                    <span className="font-bold text-emerald-300 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                      {sug.charA.mapped}
                    </span>
                  </div>
                  {sug.charA.role && sug.charA.role !== "Chưa rõ" && (
                    <div className="text-[10px] text-slate-400">
                      🎭 Vai trò: <span className="text-slate-200">{sug.charA.role}</span>
                    </div>
                  )}
                </div>

                {/* Entry B */}
                <div className="p-2.5 bg-slate-900/70 border border-slate-800 rounded-lg space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="font-semibold text-indigo-300">Nhân vật B</span>
                    {sug.charB.source && (
                      <span className="bg-slate-800 px-1.5 py-0.2 rounded text-[9px] uppercase">
                        {sug.charB.source}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-indigo-200 font-bold bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-900/40">
                      {sug.charB.original}
                    </span>
                    <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                    <span className="font-bold text-emerald-300 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                      {sug.charB.mapped}
                    </span>
                  </div>
                  {sug.charB.role && sug.charB.role !== "Chưa rõ" && (
                    <div className="text-[10px] text-slate-400">
                      🎭 Vai trò: <span className="text-slate-200">{sug.charB.role}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Action options */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* Keep A */}
                  <button
                    type="button"
                    onClick={() => onMerge(sug.charA, sug.charB.original)}
                    className="flex items-center gap-1 px-2.5 py-1 bg-purple-900/40 hover:bg-purple-800/60 border border-purple-700/60 text-purple-200 text-[11px] font-bold rounded cursor-pointer transition-colors"
                    title={`Giữ tên gốc "${sug.charA.original}" và dịch "${sug.charA.mapped}"`}
                  >
                    <Check className="w-3 h-3" />
                    <span>Giữ A ({sug.charA.mapped})</span>
                  </button>

                  {/* Keep B */}
                  <button
                    type="button"
                    onClick={() => onMerge(sug.charB, sug.charA.original)}
                    className="flex items-center gap-1 px-2.5 py-1 bg-indigo-900/40 hover:bg-indigo-800/60 border border-indigo-700/60 text-indigo-200 text-[11px] font-bold rounded cursor-pointer transition-colors"
                    title={`Giữ tên gốc "${sug.charB.original}" và dịch "${sug.charB.mapped}"`}
                  >
                    <Check className="w-3 h-3" />
                    <span>Giữ B ({sug.charB.mapped})</span>
                  </button>

                  {/* Smart Merge */}
                  <button
                    type="button"
                    onClick={() =>
                      onMerge(
                        {
                          ...sug.charA,
                          mapped: sug.suggestedMapped,
                          role: sug.suggestedRole,
                          manuallyEdited: true,
                        },
                        sug.charB.original
                      )
                    }
                    className="flex items-center gap-1 px-2.5 py-1 bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-700/60 text-emerald-200 text-[11px] font-bold rounded cursor-pointer transition-colors"
                    title={`Gộp tên dịch "${sug.suggestedMapped}" & vai trò "${sug.suggestedRole}"`}
                  >
                    <Merge className="w-3 h-3" />
                    <span>Gộp Thông Minh</span>
                  </button>
                </div>

                {/* Dismiss */}
                <button
                  type="button"
                  onClick={() => handleDismiss(sug.id)}
                  className="flex items-center gap-1 px-2 py-1 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 text-[10px] font-semibold rounded cursor-pointer transition-colors"
                >
                  <X className="w-3 h-3" /> Bỏ qua
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
