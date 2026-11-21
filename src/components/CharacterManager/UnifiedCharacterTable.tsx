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
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-memory-tint text-memory-accent border border-memory-line">
          <Users className="w-3 h-3" /> Nhân vật
        </span>
      );
    }
    if (kind === "honorific") {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-memory-warning-fill text-memory-warning border border-memory-warning-line">
          <Tag className="w-3 h-3" /> Xưng hô
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-memory-tint text-memory-accent border border-memory-line">
        <UserCheck className="w-3 h-3" /> Ngôi 3
      </span>
    );
  };

  const rowBg = (r: UnifiedRow) => {
    if (r.duplicateSeverity === "cross_kind")
      return "bg-memory-danger-fill border-l-2 border-l-rose-500";
    if (r.duplicateSeverity === "same_kind")
      return "bg-memory-warning-fill border-l-2 border-l-amber-500";
    if (r.duplicateSeverity === "same_mapped")
      return "bg-memory-warning-fill border-l-2 border-l-yellow-600";
    return "bg-memory-soft border-l-2 border-l-transparent";
  };

  return (
    <div className="space-y-3 animate-fadeIn">
      {/* Header thống kê */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="p-2.5 bg-memory-soft border border-memory-line rounded-lg">
          <div className="text-[10px] text-memory-muted uppercase font-bold">
            Tổng mục
          </div>
          <div className="text-lg font-black text-memory-ink">{stats.total}</div>
          <div className="text-[10px] text-memory-muted">
            {stats.totalChars} nhân vật · {stats.totalHon} xưng hô
          </div>
        </div>
        <div className="p-2.5 bg-memory-danger-fill border border-memory-danger-line rounded-lg">
          <div className="text-[10px] text-memory-danger uppercase font-bold">
            Trùng gốc khác loại
          </div>
          <div className="text-lg font-black text-memory-danger">
            {stats.duplicateCross}
          </div>
          <div className="text-[10px] text-memory-danger">Cần xử lý ngay</div>
        </div>
        <div className="p-2.5 bg-memory-warning-fill border border-memory-warning-line rounded-lg">
          <div className="text-[10px] text-memory-warning uppercase font-bold">
            Trùng gốc cùng loại
          </div>
          <div className="text-lg font-black text-memory-warning">
            {stats.duplicateSame}
          </div>
          <div className="text-[10px] text-memory-warning">Lỗi dữ liệu</div>
        </div>
        <div className="p-2.5 bg-memory-warning-fill border border-memory-warning-line rounded-lg">
          <div className="text-[10px] text-memory-warning uppercase font-bold">
            Trùng tên dịch
          </div>
          <div className="text-lg font-black text-memory-warning">
            {stats.duplicateMapped}
          </div>
          <div className="text-[10px] text-memory-warning">Cần xem lại</div>
        </div>
      </div>

      {/* Cảnh báo tổng */}
      {stats.duplicateCross > 0 && (
        <div className="p-3 bg-memory-danger-fill border border-memory-danger-line rounded-xl flex items-start gap-2.5 shadow-lg">
          <AlertTriangle className="w-5 h-5 text-memory-danger shrink-0 mt-0.5" />
          <div className="text-xs text-memory-danger leading-relaxed">
            <p className="font-bold text-memory-danger">
              Phát hiện {stats.duplicateCross} mục bị trùng tên gốc giữa các
              bảng khác loại!
            </p>
            <p className="text-memory-danger mt-0.5">
              Ví dụ một cái tên vừa nằm ở bảng Nhân Vật vừa ở bảng Xưng Hô →
              AI sẽ nhầm lẫn khi dịch. Bấm{" "}
              <strong className="text-memory-ink">Chuyển loại</strong> hoặc{" "}
              <strong className="text-memory-ink">Xóa</strong> để xử lý.
            </p>
          </div>
        </div>
      )}

      {/* Filter bar */}
      <div className="bg-memory-surface p-2.5 rounded-xl border border-memory-line flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-memory-muted" />
          <input
            type="text"
            placeholder="Tìm theo tên gốc, tên dịch, vai trò..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-memory-soft border border-memory-line focus:border-memory-accent rounded-lg pl-8 pr-3 py-1.5 text-xs text-memory-ink outline-none"
          />
        </div>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as any)}
          className="bg-memory-soft border border-memory-line rounded-lg px-2.5 py-1.5 text-xs text-memory-ink outline-none cursor-pointer"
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
              ? "bg-memory-danger-action text-white border-memory-danger-line"
              : "bg-memory-soft text-memory-muted border-memory-line hover:border-memory-danger-line"
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          Chỉ trùng lặp ({totalDuplicates})
        </button>
      </div>

      {/* Bảng tổng hợp */}
      <div className="border border-memory-line rounded-xl overflow-hidden bg-memory-surface shadow-xl">
        <div className="memory-table-scroll max-h-[520px] overflow-auto" tabIndex={0} role="region" aria-label="Bảng tổng hợp có thể cuộn ngang">
          <table className="w-full min-w-[760px] text-left text-xs border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-memory-soft border-b border-memory-line text-[11px] font-bold text-memory-muted uppercase tracking-wider">
                <th className="py-2.5 px-3 w-12 text-center">STT</th>
                <th className="py-2.5 px-3">Loại</th>
                <th className="py-2.5 px-3">Tên gốc (Trung)</th>
                <th className="py-2.5 px-3">Tên dịch (Việt)</th>
                <th className="py-2.5 px-3">Vai trò</th>
                <th className="py-2.5 px-3">Cặp xưng hô</th>
                <th className="py-2.5 px-3 w-32 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-memory-line">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-memory-muted">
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
                    className={`transition-colors hover:bg-memory-tint ${rowBg(r)}`}
                  >
                    <td className="py-2 px-3 text-center text-memory-muted font-mono">
                      {idx + 1}
                    </td>
                    <td className="py-2 px-3">{kindBadge(r.kind)}</td>
                    <td className="py-2 px-3 font-mono font-bold text-memory-accent">
                      {r.original}
                    </td>
                    <td className="py-2 px-3 font-sans font-bold text-memory-accent">
                      {r.mapped}
                    </td>
                    <td className="py-2 px-3 text-memory-muted text-[11px]">
                      {r.role}
                    </td>
                    <td className="py-2 px-3 text-[10px] font-mono">
                      {r.relationships.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {r.relationships.slice(0, 2).map((rel, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 bg-memory-soft border border-memory-line rounded px-1.5 py-0.5 text-memory-muted"
                              title={`Với ${rel.withChar}: ${rel.aToB}${
                                rel.bToA ? ` / ${rel.bToA}` : ""
                              }`}
                            >
                              <MoveRight className="w-2.5 h-2.5 text-memory-muted" />
                              <span className="text-memory-muted">
                                {rel.withChar}
                              </span>
                              <span className="text-memory-warning">
                                {rel.aToB}
                              </span>
                            </span>
                          ))}
                          {r.relationships.length > 2 && (
                            <span className="text-memory-muted">
                              +{r.relationships.length - 2}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-memory-muted italic">--</span>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopyRow(r)}
                          className="p-1 text-memory-muted hover:text-memory-accent rounded hover:bg-memory-tint transition-colors cursor-pointer"
                          title="Sao chép dòng"
                        >
                          {copiedId === r.id ? (
                            <Check className="w-3.5 h-3.5 text-memory-accent" />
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
                            className="p-1 text-memory-warning hover:text-memory-warning rounded hover:bg-memory-tint transition-colors cursor-pointer"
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
                            className="p-1 text-memory-accent hover:text-memory-accent rounded hover:bg-memory-tint transition-colors cursor-pointer"
                            title="Chuyển sang bảng Nhân Vật"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {r.kind !== "character" && onEditHonorific && (
                          <button
                            type="button"
                            onClick={() => onEditHonorific(r.rawRef as HonorificTerm)}
                            className="p-1 text-memory-muted hover:text-memory-accent rounded hover:bg-memory-tint transition-colors cursor-pointer"
                            title="Chỉnh sửa danh xưng"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (r.kind === "character") {
                              onDeleteCharacter(r.original);
                            } else {
                              onDeleteHonorific(r.original);
                            }
                          }}
                          className="p-1 text-memory-muted hover:text-memory-danger rounded hover:bg-memory-tint transition-colors cursor-pointer"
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
