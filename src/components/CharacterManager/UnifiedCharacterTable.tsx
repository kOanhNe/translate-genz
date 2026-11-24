import React, { useMemo, useState } from "react";
import {
  Search, Users, Tag, UserCheck, Trash2, Pencil,
  ArrowRight, Filter, Layers, Copy, Check, MoveRight
} from "lucide-react";
import {
  CharacterName,
  HonorificTerm,
  CharacterRelationship,
  memoryKey,
} from "../../types";
import { stripPunctuationAndSpaces, stripVietnameseDiacritics } from "../../characterDuplicateDetection";

export interface UnifiedCharacterTableProps {
  characterNames: CharacterName[];
  honorificTerms: HonorificTerm[];
  relationships: CharacterRelationship[];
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
  onDeleteHonorific,
  onMoveCharacterToHonorific,
  onMoveHonorificToCharacter,
  onEditHonorific,
}) => {
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | UnifiedKind>("all");
  const [showOnlyDuplicates, setShowOnlyDuplicates] = useState(true);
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

    // 4. Phát hiện trùng lặp (chuẩn hóa NFKC, bỏ dấu câu/khoảng trắng, đối chiếu biệt danh & bỏ dấu tiếng Việt)
    const byOriginal = new Map<string, UnifiedRow[]>();
    const byMapped = new Map<string, UnifiedRow[]>();
    const addToGroup = (map: Map<string, UnifiedRow[]>, key: string, row: UnifiedRow) => {
      if (!key) return;
      let group = map.get(key);
      if (!group) {
        group = [];
        map.set(key, group);
      }
      if (!group.includes(row)) group.push(row);
    };

    list.forEach((r) => {
      const oKey = stripPunctuationAndSpaces(r.original) || memoryKey(r.original);
      const mKey = stripVietnameseDiacritics(r.mapped);
      addToGroup(byOriginal, oKey, r);
      addToGroup(byMapped, mKey, r);
      if (r.kind === "character") {
        const charRef = r.rawRef as CharacterName;
        (charRef.aliases || []).forEach((alias) => {
          const aliasKey = stripPunctuationAndSpaces(alias) || memoryKey(alias);
          addToGroup(byOriginal, aliasKey, r);
        });
      }
    });

    // Trùng tên gốc hoặc biệt danh
    byOriginal.forEach((group) => {
      if (group.length > 1) {
        const kinds = new Set(group.map((r) => r.kind));
        const severity: "cross_kind" | "same_kind" =
          kinds.size > 1 ? "cross_kind" : "same_kind";
        group.forEach((r) => {
          const others = group.filter((x) => x.id !== r.id).map((x) => x.id);
          r.duplicateIds = [...new Set([...r.duplicateIds, ...others])];
          if (r.duplicateSeverity !== "cross_kind") {
            r.duplicateSeverity = severity;
          }
        });
      }
    });

    // Trùng tên dịch (kể cả khi bỏ dấu tiếng Việt, khác tên gốc) — cảnh báo nhẹ
    byMapped.forEach((group) => {
      if (group.length > 1) {
        const distinctOriginals = new Set(
          group.map((r) => stripPunctuationAndSpaces(r.original) || memoryKey(r.original))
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

  const totalDuplicates = rows.filter((row) => row.duplicateIds.length > 0).length;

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
      {/* Filter bar */}
      <div className="bg-memory-surface p-2.5 rounded-xl border border-memory-line flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-memory-muted" />
          <input
            type="text"
            aria-label="Tìm trong bảng đối chiếu"
            placeholder="Tìm theo tên gốc, tên dịch, vai trò..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-memory-soft border border-memory-line focus:border-memory-accent rounded-lg pl-8 pr-3 py-1.5 text-xs text-memory-ink outline-none"
          />
        </div>

        <select
          aria-label="Loại mục cần đối chiếu"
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
          aria-pressed={showOnlyDuplicates}
          onClick={() => setShowOnlyDuplicates((p) => !p)}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${
            showOnlyDuplicates
              ? "bg-memory-danger-action text-white border-memory-danger-line"
              : "bg-memory-soft text-memory-muted border-memory-line hover:border-memory-danger-line"
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          Chỉ các mục trùng ({totalDuplicates})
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

                        {r.kind !== "character" && <button
                          type="button"
                          onClick={() => onDeleteHonorific(r.original)}
                          className="p-1 text-memory-muted hover:text-memory-danger rounded hover:bg-memory-tint transition-colors cursor-pointer"
                          title="Xóa"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>}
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
