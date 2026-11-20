import React, { useMemo, useState } from "react";
import {
  Search, AlertTriangle, Users, Tag, UserCheck, Trash2, Pencil,
  ArrowRight, Filter, Layers, Copy, Check, MoveRight
} from "lucide-react";
import {
  CharacterName,
  HonorificTerm,
  CharacterRelationship,
} from "../../types";

export interface UnifiedCharacterTableProps {
  characterNames: CharacterName[];
  honorificTerms: HonorificTerm[];
  relationships: CharacterRelationship[];
  onDeleteCharacter: (original: string) => void;
  onDeleteHonorific: (original: string) => void;
  onMoveCharacterToHonorific: (char: CharacterName) => void;
  onMoveHonorificToCharacter: (hon: HonorificTerm) => void;
  onEditCharacter?: (char: CharacterName) => void;
  onEditHonorific?: (hon: HonorificTerm) => void;
}

type UnifiedKind = "character" | "honorific" | "third_person";

interface UnifiedRow {
  id: string;
  original: string;
  mapped: string;
  role: string;
  kind: UnifiedKind;
  source?: "auto" | "manual";
  relationships: { withChar: string; aToB: string; bToA?: string }[];
  duplicateIds: string[];
  duplicateSeverity?: "cross_kind" | "same_kind" | "same_mapped";
  rawRef: CharacterName | HonorificTerm;
}

export const UnifiedCharacterTable: React.FC<UnifiedCharacterTableProps> = ({
  characterNames,
  honorificTerms,
  relationships,
  onDeleteCharacter,
  onDeleteHonorific,
  onMoveCharacterToHonorific,
  onMoveHonorificToCharacter,
  onEditCharacter,
  onEditHonorific,
}) => {
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | UnifiedKind>("all");
  const [showOnlyDuplicates, setShowOnlyDuplicates] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // ============ BUILD UNIFIED ROWS ============
  const rows = useMemo<UnifiedRow[]>(() => {
    const list: UnifiedRow[] = [];

    // 1. Tên nhân vật
    characterNames.forEach((c) => {
      if (!c.original?.trim()) return;
      list.push({
        id: `char::${c.original}`,
        original: c.original.trim(),
        mapped: (c.mapped || "").trim() || c.original.trim(),
        role: (c.role || "Chưa rõ").trim(),
        kind: "character",
        source: c.source,
        relationships: [],
        duplicateIds: [],
        rawRef: c,
      });
    });

    // 2. Xưng hô / Danh xưng ngôi 3
    honorificTerms.forEach((h) => {
      if (!h.original?.trim()) return;
      const kind: UnifiedKind =
        h.type === "third_person" ? "third_person" : "honorific";
      list.push({
        id: `hon::${h.original}`,
        original: h.original.trim(),
        mapped: (h.mapped || "").trim() || h.original.trim(),
        role:
          h.type === "kinship"
            ? "Thân tộc / Gia đình"
            : h.type === "honorific"
            ? "Kính ngữ / Chức danh"
            : "Danh xưng ngôi 3",
        kind,
        source: h.source,
        relationships: [],
        duplicateIds: [],
        rawRef: h,
      });
    });

    // 3. Đính kèm cặp xưng hô từ ma trận
    const relMap = new Map<
      string,
      { withChar: string; aToB: string; bToA?: string }[]
    >();
    relationships.forEach((r) => {
      if (!r.personA || !r.personB) return;
      const aKey = r.personA.trim().toLowerCase();
      const bKey = r.personB.trim().toLowerCase();
      if (!relMap.has(aKey)) relMap.set(aKey, []);
      if (!relMap.has(bKey)) relMap.set(bKey, []);
      relMap.get(aKey)!.push({
        withChar: r.personB,
        aToB: r.aToB,
        bToA: r.bToA,
      });
      relMap.get(bKey)!.push({
        withChar: r.personA,
        aToB: r.bToA || r.aToB,
        bToA: r.aToB,
      });
    });
    list.forEach((r) => {
      r.relationships = relMap.get(r.original.toLowerCase()) || [];
    });

    // 4. Phát hiện trùng lặp
    const byOriginal = new Map<string, UnifiedRow[]>();
    const byMapped = new Map<string, UnifiedRow[]>();
    list.forEach((r) => {
      const oKey = r.original.toLowerCase();
      const mKey = r.mapped.toLowerCase();
      if (!byOriginal.has(oKey)) byOriginal.set(oKey, []);
      if (!byMapped.has(mKey)) byMapped.set(mKey, []);
      byOriginal.get(oKey)!.push(r);
      byMapped.get(mKey)!.push(r);
    });

    // Trùng tên gốc
    byOriginal.forEach((group) => {
      if (group.length > 1) {
        const kinds = new Set(group.map((r) => r.kind));
        const severity: "cross_kind" | "same_kind" =
          kinds.size > 1 ? "cross_kind" : "same_kind";
        group.forEach((r) => {
          r.duplicateIds = group.filter((x) => x.id !== r.id).map((x) => x.id);
          r.duplicateSeverity = severity;
        });
      }
    });

    // Trùng tên dịch (khác gốc) — cảnh báo nhẹ
    byMapped.forEach((group) => {
      if (group.length > 1) {
        const distinctOriginals = new Set(
          group.map((r) => r.original.toLowerCase())
        );
        if (distinctOriginals.size > 1) {
          group.forEach((r) => {
            if (r.duplicateIds.length === 0) {
              r.duplicateIds = group
                .filter((x) => x.id !== r.id)
                .map((x) => x.id);
              r.duplicateSeverity = "same_mapped";
            }
          });
        }
      }
    });

    return list;
  }, [characterNames, honorificTerms, relationships]);

  // ============ FILTERED ============
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (kindFilter !== "all" && r.kind !== kindFilter) return false;
      if (showOnlyDuplicates && r.duplicateIds.length === 0) return false;
      if (!q) return true;
      return (
        r.original.toLowerCase().includes(q) ||
        r.mapped.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q)
      );
    });
  }, [rows, search, kindFilter, showOnlyDuplicates]);

  // ============ STATS ============
  const stats = useMemo(() => {
    const totalChars = characterNames.length;
    const totalHon = honorificTerms.length;
    const duplicateCross = rows.filter(
      (r) => r.duplicateSeverity === "cross_kind"
    ).length;
    const duplicateSame = rows.filter(
      (r) => r.duplicateSeverity === "same_kind"
    ).length;
    const duplicateMapped = rows.filter(
      (r) => r.duplicateSeverity === "same_mapped"
    ).length;
    return {
      total: rows.length,
      totalChars,
      totalHon,
      duplicateCross,
      duplicateSame,
      duplicateMapped,
    };
  }, [rows, characterNames, honorificTerms]);

  const totalDuplicates =
    stats.duplicateCross + stats.duplicateSame + stats.duplicateMapped;

  // ============ HANDLERS ============
  const handleCopyRow = (r: UnifiedRow) => {
    const text = `${r.original} → ${r.mapped} | ${r.role}`;
    navigator.clipboard.writeText(text);
    setCopiedId(r.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const kindBadge = (kind: UnifiedKind) => {
    if (kind === "character") {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-950/60 text-purple-300 border border-purple-800/60">
          <Users className="w-3 h-3" /> Nhân vật
        </span>
      );
    }
    if (kind === "honorific") {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-950/60 text-amber-300 border border-amber-800/60">
          <Tag className="w-3 h-3" /> Xưng hô
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-950/60 text-cyan-300 border border-cyan-800/60">
        <UserCheck className="w-3 h-3" /> Ngôi 3
      </span>
    );
  };

  const rowBg = (r: UnifiedRow) => {
    if (r.duplicateSeverity === "cross_kind")
      return "bg-rose-950/25 border-l-2 border-l-rose-500";
    if (r.duplicateSeverity === "same_kind")
      return "bg-amber-950/25 border-l-2 border-l-amber-500";
    if (r.duplicateSeverity === "same_mapped")
      return "bg-yellow-950/15 border-l-2 border-l-yellow-600";
    return "bg-slate-900/40 border-l-2 border-l-transparent";
  };

  return (
    <div className="space-y-3 animate-fadeIn">
      {/* Header thống kê */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="p-2.5 bg-slate-900/60 border border-slate-800 rounded-lg">
          <div className="text-[10px] text-slate-500 uppercase font-bold">
            Tổng mục
          </div>
          <div className="text-lg font-black text-slate-100">{stats.total}</div>
          <div className="text-[10px] text-slate-500">
            {stats.totalChars} nhân vật · {stats.totalHon} xưng hô
          </div>
        </div>
        <div className="p-2.5 bg-rose-950/40 border border-rose-800/50 rounded-lg">
          <div className="text-[10px] text-rose-400 uppercase font-bold">
            Trùng gốc khác loại
          </div>
          <div className="text-lg font-black text-rose-300">
            {stats.duplicateCross}
          </div>
          <div className="text-[10px] text-rose-500">Cần xử lý ngay</div>
        </div>
        <div className="p-2.5 bg-amber-950/40 border border-amber-800/50 rounded-lg">
          <div className="text-[10px] text-amber-400 uppercase font-bold">
            Trùng gốc cùng loại
          </div>
          <div className="text-lg font-black text-amber-300">
            {stats.duplicateSame}
          </div>
          <div className="text-[10px] text-amber-500">Lỗi dữ liệu</div>
        </div>
        <div className="p-2.5 bg-yellow-950/30 border border-yellow-800/50 rounded-lg">
          <div className="text-[10px] text-yellow-400 uppercase font-bold">
            Trùng tên dịch
          </div>
          <div className="text-lg font-black text-yellow-300">
            {stats.duplicateMapped}
          </div>
          <div className="text-[10px] text-yellow-500">Cần xem lại</div>
        </div>
      </div>

      {/* Cảnh báo tổng */}
      {stats.duplicateCross > 0 && (
        <div className="p-3 bg-gradient-to-r from-rose-950/70 via-rose-950/40 to-slate-900 border border-rose-600/70 rounded-xl flex items-start gap-2.5 shadow-lg">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="text-xs text-rose-200 leading-relaxed">
            <p className="font-bold text-rose-100">
              Phát hiện {stats.duplicateCross} mục bị trùng tên gốc giữa các
              bảng khác loại!
            </p>
            <p className="text-rose-300/90 mt-0.5">
              Ví dụ một cái tên vừa nằm ở bảng Nhân Vật vừa ở bảng Xưng Hô →
              AI sẽ nhầm lẫn khi dịch. Bấm{" "}
              <strong className="text-white">Chuyển loại</strong> hoặc{" "}
              <strong className="text-white">Xóa</strong> để xử lý.
            </p>
          </div>
        </div>
      )}

      {/* Filter bar */}
      <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800/80 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="Tìm theo tên gốc, tên dịch, vai trò..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 outline-none"
          />
        </div>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as any)}
          className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none cursor-pointer"
        >
          <option value="all">Tất cả loại</option>
          <option value="character">Chỉ Nhân vật</option>
          <option value="honorific">Chỉ Xưng hô</option>
          <option value="third_person">Chỉ Ngôi 3</option>
        </select>

        <button
          type="button"
          onClick={() => setShowOnlyDuplicates((p) => !p)}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${
            showOnlyDuplicates
              ? "bg-rose-600 text-white border-rose-500"
              : "bg-slate-900 text-slate-300 border-slate-800 hover:border-rose-600/50"
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          Chỉ trùng lặp ({totalDuplicates})
        </button>
      </div>

      {/* Bảng tổng hợp */}
      <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/80 shadow-xl">
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-900 border-b border-slate-800 text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                <th className="py-2.5 px-3 w-12 text-center">STT</th>
                <th className="py-2.5 px-3">Loại</th>
                <th className="py-2.5 px-3">Tên gốc (Trung)</th>
                <th className="py-2.5 px-3">Tên dịch (Việt)</th>
                <th className="py-2.5 px-3">Vai trò</th>
                <th className="py-2.5 px-3">Cặp xưng hô</th>
                <th className="py-2.5 px-3 w-32 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    <Layers className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <p className="text-xs">
                      {rows.length === 0
                        ? "Chưa có nhân vật hay xưng hô nào."
                        : "Không có mục nào khớp bộ lọc."}
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((r, idx) => (
                  <tr
                    key={r.id}
                    className={`transition-colors hover:bg-slate-900/70 ${rowBg(r)}`}
                  >
                    <td className="py-2 px-3 text-center text-slate-500 font-mono">
                      {idx + 1}
                    </td>
                    <td className="py-2 px-3">{kindBadge(r.kind)}</td>
                    <td className="py-2 px-3 font-mono font-bold text-purple-300">
                      {r.original}
                    </td>
                    <td className="py-2 px-3 font-sans font-bold text-emerald-300">
                      {r.mapped}
                    </td>
                    <td className="py-2 px-3 text-slate-300 text-[11px]">
                      {r.role}
                    </td>
                    <td className="py-2 px-3 text-[10px] font-mono">
                      {r.relationships.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {r.relationships.slice(0, 2).map((rel, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 bg-slate-900/80 border border-slate-800 rounded px-1.5 py-0.5 text-slate-300"
                              title={`Với ${rel.withChar}: ${rel.aToB}${
                                rel.bToA ? ` / ${rel.bToA}` : ""
                              }`}
                            >
                              <MoveRight className="w-2.5 h-2.5 text-slate-500" />
                              <span className="text-slate-400">
                                {rel.withChar}
                              </span>
                              <span className="text-amber-300">
                                {rel.aToB}
                              </span>
                            </span>
                          ))}
                          {r.relationships.length > 2 && (
                            <span className="text-slate-500">
                              +{r.relationships.length - 2}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-600 italic">--</span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyRow(r)}
                          className="p-1 text-slate-400 hover:text-emerald-400 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                          title="Sao chép dòng"
                        >
                          {copiedId === r.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {/* Nút chuyển loại */}
                        {r.kind === "character" && (
                          <button
                            type="button"
                            onClick={() =>
                              onMoveCharacterToHonorific(
                                r.rawRef as CharacterName
                              )
                            }
                            className="p-1 text-amber-400 hover:text-amber-300 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                            title="Chuyển sang bảng Xưng Hô"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {(r.kind === "honorific" ||
                          r.kind === "third_person") && (
                          <button
                            type="button"
                            onClick={() =>
                              onMoveHonorificToCharacter(
                                r.rawRef as HonorificTerm
                              )
                            }
                            className="p-1 text-purple-400 hover:text-purple-300 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                            title="Chuyển sang bảng Nhân Vật"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (r.kind === "character" && onEditCharacter) {
                              onEditCharacter(r.rawRef as CharacterName);
                            } else if (onEditHonorific) {
                              onEditHonorific(r.rawRef as HonorificTerm);
                            }
                          }}
                          className="p-1 text-slate-400 hover:text-blue-400 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                          title="Chỉnh sửa"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (r.kind === "character") {
                              onDeleteCharacter(r.original);
                            } else {
                              onDeleteHonorific(r.original);
                            }
                          }}
                          className="p-1 text-slate-400 hover:text-rose-400 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                          title="Xóa"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

UnifiedCharacterTable.displayName = "UnifiedCharacterTable";
