import React, { useState, useMemo } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  ArrowRightLeft,
  Search,
  Sparkles,
  FileSpreadsheet,
  Download,
  Upload,
  ClipboardPaste,
  Layers,
  AlertTriangle
} from "lucide-react";
import {
  CharacterRelationship,
  CharacterName,
  getCanonicalPairKey,
  deduplicateRelationships,
  memoryKey,
  resolveCharacter,
  sanitizeVietnameseNote,
  cleanNameOrPronoun
} from "../../types";

export interface RelationshipMatrixProps {
  relationships: CharacterRelationship[];
  onSaveRelationships: (rels: CharacterRelationship[]) => void;
  characterNames: CharacterName[];
  detectedRelationships?: CharacterRelationship[];
  onApplyDetected?: (detected: CharacterRelationship[]) => void;
}

export const RelationshipMatrix: React.FC<RelationshipMatrixProps> = ({
  relationships = [],
  onSaveRelationships,
  characterNames = [],
  detectedRelationships = [],
  onApplyDetected
}) => {
  // New relationship inline form
  const [personA, setPersonA] = useState("");
  const [personB, setPersonB] = useState("");
  const [aToB, setAToB] = useState("");
  const [bToA, setBToA] = useState("");
  const [context, setContext] = useState("");
  const [note, setNote] = useState("");

  // Edit inline row state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPersonA, setEditPersonA] = useState("");
  const [editPersonB, setEditPersonB] = useState("");
  const [editAToB, setEditAToB] = useState("");
  const [editBToA, setEditBToA] = useState("");
  const [editContext, setEditContext] = useState("");
  const [editNote, setEditNote] = useState("");

  // Search & Filter
  const [searchFilter, setSearchFilter] = useState("");
  const [selectedCharFilter, setSelectedCharFilter] = useState<string>("all");

  // Quick Paste Modal / Textarea State
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pasteRawText, setPasteRawText] = useState("");

  // Notification / Flash message
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Quick preset pairs
  const PRONOUN_PRESETS = [
    { label: "tôi - cậu / tôi - em", a: "tôi - cậu", b: "tôi - em", ctx: "Bạn bè / Đồng nghiệp" },
    { label: "tôi - anh / tôi - cậu", a: "tôi - anh", b: "tôi - cậu", ctx: "Cấp dưới - Cấp trên" },
    { label: "ta - nàng / ta - chàng", a: "ta - nàng", b: "ta - chàng", ctx: "Bạn lữ / Vợ chồng" },
    { label: "anh - em / em - anh", a: "anh - em", b: "em - anh", ctx: "Người yêu / Vợ chồng / Huynh muội" },
    { label: "mẫu thân - con / con - mẫu thân", a: "mẫu thân - con", b: "con - mẫu thân", ctx: "Mẹ con" },
    { label: "phụ thân - con / con - phụ thân", a: "phụ thân - con", b: "con - phụ thân", ctx: "Cha con" },
    { label: "ta - ngươi / ngươi - ta", a: "ta - ngươi", b: "ngươi - ta", ctx: "Cổ đại / Bạn bè / Đồng hành" }
  ];

  // Unique character list from characters and relationships
  const availableCharacters = useMemo(() => {
    const set = new Set<string>();
    characterNames.forEach(c => {
      if (c.mapped?.trim()) set.add(c.mapped.trim());
      else if (c.original?.trim()) set.add(c.original.trim());
    });
    relationships.forEach(r => {
      if (r.personA?.trim()) set.add(r.personA.trim());
      if (r.personB?.trim()) set.add(r.personB.trim());
    });
    return Array.from(set).sort();
  }, [characterNames, relationships]);

  // Check if current personA & personB in the inline form already exists (either A->B or B->A)
  const existingPairConflict = useMemo(() => {
    if (!personA.trim() || !personB.trim()) return null;
    const targetKey = getCanonicalPairKey(
      resolveCharacter(characterNames, personA)?.original || personA,
      resolveCharacter(characterNames, personB)?.original || personB
    );
    return relationships.find(r => getCanonicalPairKey(r.personAOriginal || r.personA, r.personBOriginal || r.personB) === targetKey) || null;
  }, [characterNames, personA, personB, relationships]);

  // Canonical deduplicated relationships list
  const canonicalRelationships = useMemo(() => {
    return deduplicateRelationships(relationships).deduped;
  }, [relationships]);

  // Detect duplicated / reversed pairs in the entire relationships list right now
  const duplicatePairsCount = useMemo(() => {
    const { mergedCount } = deduplicateRelationships(relationships);
    return mergedCount;
  }, [relationships]);

  // Tự động đồng bộ và lưu danh sách đã dọn sạch vào story nếu phát hiện có trùng lặp
  React.useEffect(() => {
    if (duplicatePairsCount > 0) {
      onSaveRelationships(canonicalRelationships);
    }
  }, [duplicatePairsCount, canonicalRelationships, onSaveRelationships]);

  // Filtered rows
  const filteredRelationships = useMemo(() => {
    return canonicalRelationships.filter(rel => {
      const matchSearch =
        searchFilter.trim() === "" ||
        rel.personA.toLowerCase().includes(searchFilter.toLowerCase()) ||
        rel.personB.toLowerCase().includes(searchFilter.toLowerCase()) ||
        rel.aToB.toLowerCase().includes(searchFilter.toLowerCase()) ||
        (rel.bToA || "").toLowerCase().includes(searchFilter.toLowerCase()) ||
        (rel.context || "").toLowerCase().includes(searchFilter.toLowerCase());

      const matchChar =
        selectedCharFilter === "all" ||
        rel.personA.toLowerCase() === selectedCharFilter.toLowerCase() ||
        rel.personB.toLowerCase() === selectedCharFilter.toLowerCase();

      return matchSearch && matchChar;
    });
  }, [canonicalRelationships, searchFilter, selectedCharFilter]);

  const showFlash = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => {
      setActionNotice(null);
    }, 4500);
  };

  // One-click deduplication & merge
  const handleAutoDeduplicate = () => {
    const { deduped, mergedCount } = deduplicateRelationships(relationships);
    if (mergedCount === 0) {
      showFlash("Không phát hiện cặp xưng hô nào bị trùng lặp!");
      return;
    }
    onSaveRelationships(deduped);
    showFlash(`✅ Đã tự động dọn sạch và hợp nhất thành công ${mergedCount} cặp xưng hô bị trùng lặp / đảo ngược!`);
  };

  const handleAddRelationship = () => {
    if (!personA.trim() || !personB.trim() || !aToB.trim()) return;
    const characterA = resolveCharacter(characterNames, personA);
    const characterB = resolveCharacter(characterNames, personB);
    const a = characterA?.mapped || personA.trim();
    const b = characterB?.mapped || personB.trim();
    if (memoryKey(characterA?.original || a) === memoryKey(characterB?.original || b)) {
      alert("Nhân vật A và Nhân vật B không được trùng tên nhau!");
      return;
    }

    const a2b = aToB.trim();
    const b2a = bToA.trim() || undefined;
    const cleanCtx = sanitizeVietnameseNote(context) || undefined;
    const cleanNt = sanitizeVietnameseNote(note) || undefined;
    const targetKey = getCanonicalPairKey(characterA?.original || a, characterB?.original || b);

    // If already exists, update the existing row instead of adding a duplicate row!
    const existingIndex = relationships.findIndex(
      r => getCanonicalPairKey(r.personAOriginal || r.personA, r.personBOriginal || r.personB) === targetKey
    );

    if (existingIndex >= 0) {
      const existing = relationships[existingIndex];
      const isSameDir = memoryKey(existing.personAOriginal || existing.personA) === memoryKey(characterA?.original || a);
      const updatedList = [...relationships];

      if (isSameDir) {
        updatedList[existingIndex] = {
          ...existing,
          personA: a,
          personB: b,
          aToB: a2b,
          bToA: b2a || existing.bToA,
          context: cleanCtx || existing.context,
          note: cleanNt || existing.note,
          source: "manual"
        };
      } else {
        // Reverse dir: personA is B, personB is A
        updatedList[existingIndex] = {
          ...existing,
          bToA: a2b,
          aToB: b2a || existing.aToB,
          context: cleanCtx || existing.context,
          note: cleanNt || existing.note,
          source: "manual"
        };
      }

      const { deduped } = deduplicateRelationships(updatedList);
      onSaveRelationships(deduped);
      showFlash(`Đã cập nhật cặp xưng hô giữa "${existing.personA}" và "${existing.personB}" (tránh bị tạo lặp 2 dòng)!`);
    } else {
      const newRel: CharacterRelationship = {
        id: `rel-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        personA: a,
        personB: b,
        personAOriginal: characterA?.original,
        personBOriginal: characterB?.original,
        aToB: a2b,
        bToA: b2a,
        context: cleanCtx,
        note: cleanNt,
        source: "manual"
      };

      const { deduped } = deduplicateRelationships([...relationships, newRel]);
      onSaveRelationships(deduped);
      showFlash(`Đã thêm mới cặp xưng hô giữa "${a}" và "${b}"!`);
    }

    setPersonA("");
    setPersonB("");
    setAToB("");
    setBToA("");
    setContext("");
    setNote("");
  };

  const handleStartEdit = (rel: CharacterRelationship) => {
    setEditingId(rel.id);
    setEditPersonA(rel.personA);
    setEditPersonB(rel.personB);
    setEditAToB(rel.aToB);
    setEditBToA(rel.bToA || "");
    setEditContext(rel.context || "");
    setEditNote(rel.note || "");
  };

  const handleSaveEdit = (id: string) => {
    if (!editPersonA.trim() || !editPersonB.trim() || !editAToB.trim()) return;
    const previous = relationships.find((relationship) => relationship.id === id);
    if (!previous) return;
    const originalA = memoryKey(editPersonA) === memoryKey(previous.personA)
      ? previous.personAOriginal : resolveCharacter(characterNames, editPersonA)?.original;
    const originalB = memoryKey(editPersonB) === memoryKey(previous.personB)
      ? previous.personBOriginal : resolveCharacter(characterNames, editPersonB)?.original;
    if (memoryKey(originalA || editPersonA) === memoryKey(originalB || editPersonB)) {
      alert("Nhân vật A và B phải là hai người khác nhau.");
      return;
    }
    const updated = relationships.map(r => {
      if (r.id === id) {
        return {
          ...r,
          personA: editPersonA.trim(),
          personB: editPersonB.trim(),
          personAOriginal: originalA,
          personBOriginal: originalB,
          aToB: editAToB.trim(),
          bToA: editBToA.trim() || undefined,
          reverseManuallyCleared: !editBToA.trim() && Boolean(r.bToA || r.reverseManuallyCleared) || undefined,
          context: sanitizeVietnameseNote(editContext) || undefined,
          note: sanitizeVietnameseNote(editNote) || undefined,
          source: "manual" as const
        };
      }
      return r;
    });

    // Run deduplication in case editing caused duplicate
    const { deduped, mergedCount } = deduplicateRelationships(updated);
    onSaveRelationships(deduped);
    setEditingId(null);
    if (mergedCount > 0) {
      showFlash(`Đã lưu và tự động hợp nhất với cặp xưng hô tương ứng!`);
    } else {
      showFlash(`Đã cập nhật cặp xưng hô!`);
    }
  };

  const handleDelete = (id: string) => {
    onSaveRelationships(relationships.filter(r => r.id !== id));
  };

  const handleSwapRoles = (id: string) => {
    const updated = relationships.map(r => {
      if (r.id === id && r.bToA) {
        return {
          ...r,
          personA: r.personB,
          personB: r.personA,
          personAOriginal: r.personBOriginal,
          personBOriginal: r.personAOriginal,
          aToB: r.bToA,
          bToA: r.aToB
        };
      }
      return r;
    });
    onSaveRelationships(updated);
  };

  const handleExportCsv = () => {
    if (relationships.length === 0) return;
    const headers = ["Nhân vật A", "Nhân vật B", "A xưng với B", "B xưng lại với A", "Bối cảnh / Quan hệ", "Ghi chú"];
    const rows = relationships.map(r => [
      `"${r.personA.replace(/"/g, '""')}"`,
      `"${r.personB.replace(/"/g, '""')}"`,
      `"${r.aToB.replace(/"/g, '""')}"`,
      `"${(r.bToA || "").replace(/"/g, '""')}"`,
      `"${(r.context || "").replace(/"/g, '""')}"`,
      `"${(r.note || "").replace(/"/g, '""')}"`
    ]);

    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `ma_tran_xung_ho_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        parseAndApplyPastedText(text);
      } catch (err) {
        console.error("Lỗi đọc file CSV:", err);
        alert("Không thể đọc tệp CSV. Vui lòng kiểm tra lại định dạng tệp.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // Parse Raw Tab/Comma/Pasted Text from Excel, Google Sheets or User Chat
  const parseAndApplyPastedText = (rawText: string) => {
    if (!rawText.trim()) return;
    const lines = rawText.split(/\r?\n/).filter(l => l.trim().length > 0);
    const parsedRels: CharacterRelationship[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      // Detect header row and skip
      if (
        line.toLowerCase().includes("nhân vật a") ||
        line.toLowerCase().includes("a xưng với b") ||
        line.toLowerCase().startsWith("stt\t") ||
        line.toLowerCase().startsWith("stt,")
      ) {
        continue;
      }

      // Check if tab-separated, comma-separated, or pipe-separated
      let cols: string[] = [];
      if (line.includes("\t")) {
        cols = line.split("\t").map(c => c.trim().replace(/^"|"$/g, ""));
      } else if (line.includes("|")) {
        cols = line.split("|").map(c => c.trim().replace(/^"|"$/g, "")).filter(c => c.length > 0);
      } else {
        cols = line.split(",").map(c => c.trim().replace(/^"|"$/g, "").replace(/""/g, '"'));
      }

      // Check if first column is STT (number like 1, 2, 3...)
      let offset = 0;
      if (cols.length >= 4 && /^\d+$/.test(cols[0])) {
        offset = 1;
      }

      const pA = cleanNameOrPronoun(cols[offset]);
      const pB = cleanNameOrPronoun(cols[offset + 1]);
      const a2b = cleanNameOrPronoun(cols[offset + 2]);
      const b2a = cols[offset + 3] && cols[offset + 3] !== "--" ? cleanNameOrPronoun(cols[offset + 3]) : "";
      const ctx = cols[offset + 4] && cols[offset + 4] !== "--" ? sanitizeVietnameseNote(cols[offset + 4]) : "";
      const nt = cols[offset + 5] && cols[offset + 5] !== "--" ? sanitizeVietnameseNote(cols[offset + 5]) : "";

      if (pA && pB && a2b && pA.toLowerCase() !== "nhân vật a" && pA !== "--") {
        parsedRels.push({
          id: `rel-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 5)}`,
          personA: pA,
          personB: pB,
          aToB: a2b,
          bToA: b2a || undefined,
          context: ctx || undefined,
          note: nt || undefined,
          source: "manual"
        });
      }
    }

    if (parsedRels.length === 0) {
      alert("Không trích xuất được dòng dữ liệu hợp lệ nào từ văn bản đã dán. Vui lòng kiểm tra lại định dạng.");
      return;
    }

    // Merge & deduplicate automatically
    const combined = [...relationships, ...parsedRels];
    const { deduped, mergedCount } = deduplicateRelationships(combined);
    onSaveRelationships(deduped);

    showFlash(`✅ Đã nhập thành công ${parsedRels.length} cặp xưng hô và tự động xử lý loại bỏ ${mergedCount} cặp trùng lặp!`);
    setShowPasteModal(false);
    setPasteRawText("");
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* Action Notification Banner */}
      {actionNotice && (
        <div className="p-3 bg-emerald-950/80 border border-emerald-500 rounded-xl text-xs text-emerald-200 flex items-center justify-between gap-2 shadow-lg animate-fadeIn">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-semibold">{actionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Duplicate Warning Banner (If duplicate/reversed rows exist in table) */}
      {duplicatePairsCount > 0 && (
        <div className="p-3 bg-gradient-to-r from-amber-950/80 via-purple-950/60 to-slate-900 border border-amber-500/80 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-200 animate-fadeIn shadow-lg">
          <div className="flex items-start gap-2.5">
            <div className="p-1.5 bg-amber-500/20 text-amber-300 rounded-lg shrink-0 mt-0.5">
              <Layers className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <p className="font-bold text-amber-100 flex items-center gap-1.5">
                <span>Phát hiện {duplicatePairsCount} cặp xưng hô bị trùng lặp / đảo ngược thứ tự:</span>
              </p>
              <p className="text-[11px] text-amber-200/90 leading-relaxed mt-0.5">
                Ví dụ một số cặp như <strong className="text-white">Thiên Hạ ↔ Xích Hoa</strong>, <strong className="text-white">Thiên Hạ ↔ Bé cưng</strong>, hoặc <strong className="text-white">Thiên Hạ ↔ Hạ Hạ</strong> đang bị lưu thành nhiều dòng riêng biệt. Bấm hợp nhất để gom thành 1 dòng chuẩn xác duy nhất!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAutoDeduplicate}
            className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-lg text-xs shadow-md transition-all cursor-pointer whitespace-nowrap active:scale-95 flex items-center gap-1.5 shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 fill-current" />
            <span>Lọc Trùng & Hợp Nhất Ngay 🧹</span>
          </button>
        </div>
      )}

      {/* Header & Description */}
      <div className="bg-gradient-to-r from-emerald-950/40 via-slate-900/60 to-purple-950/40 p-3.5 rounded-xl border border-emerald-900/50 space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg border border-emerald-500/30">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-emerald-200 uppercase tracking-wide flex items-center gap-1.5">
                Bảng Excel Ma Trận Xưng Hô Song Phương
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-mono normal-case">
                  {relationships.length} cặp xưng hô
                </span>
                {duplicatePairsCount === 0 && relationships.length > 0 && (
                  <span className="text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800/80 px-2 py-0.5 rounded font-mono normal-case flex items-center gap-1">
                    <Check className="w-3 h-3" /> Đã chống trùng 2 chiều
                  </span>
                )}
              </h4>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Quick Paste from Excel / Text Button */}
            <button
              type="button"
              onClick={() => setShowPasteModal(true)}
              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-700/80 text-emerald-200 rounded-lg transition-colors cursor-pointer"
              title="Dán nhanh danh sách bảng từ Excel, Google Sheets hoặc tin nhắn văn bản"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-emerald-400" />
              <span>Dán từ Excel</span>
            </button>

            {/* Deduplicate Button */}
            <button
              type="button"
              onClick={handleAutoDeduplicate}
              disabled={relationships.length <= 1}
              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-amber-300 rounded-lg border border-slate-700/80 transition-colors cursor-pointer"
              title="Tự động kiểm tra và loại bỏ các dòng bị lặp hoặc đảo ngược chiều"
            >
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              <span>Lọc trùng</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={relationships.length === 0}
              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-300 hover:text-white rounded-lg border border-slate-700/80 transition-colors cursor-pointer"
              title="Xuất bảng xưng hô ra file Excel / CSV"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Xuất CSV</span>
            </button>

            <label className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white rounded-lg border border-slate-700/80 transition-colors cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-purple-400" />
              <span>Nhập CSV</span>
              <input type="file" accept=".csv" onChange={handleImportCsv} className="hidden" />
            </label>
          </div>
        </div>

        <p className="text-[11px] text-slate-300 leading-relaxed">
          Định hình chính xác <strong>Ai nói với Ai thì xưng hô thế nào</strong>. Hệ thống <strong>tự động nhận diện 2 chiều (A ↔ B)</strong>, nghĩa là khi bạn đã lưu cặp giữa <strong className="text-white">Thiên Hạ</strong> và <strong className="text-white">Xích Hoa</strong> thì sẽ không bị lặp lại dòng ngược lại. AI sẽ đối chiếu chính xác từng cặp nhân vật khi dịch!
        </p>
      </div>

      {/* Detected Relationships Banner if any */}
      {detectedRelationships && detectedRelationships.length > 0 && (
        <div className="p-3 bg-gradient-to-r from-emerald-950/60 via-purple-950/50 to-slate-900 border border-emerald-600/60 rounded-xl space-y-2 animate-fadeIn shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-xs text-emerald-200 font-bold uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              AI vừa phát hiện {detectedRelationships.length} cặp quan hệ đối thoại mới:
            </span>
            {onApplyDetected && (
              <button
                type="button"
                onClick={() => onApplyDetected(detectedRelationships)}
                className="px-2.5 py-1 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg transition-all cursor-pointer shadow active:scale-95 flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" /> Lưu toàn bộ vào ma trận ✅
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {detectedRelationships.map((det, idx) => (
              <div
                key={idx}
                className="inline-flex items-center gap-1.5 bg-slate-950/90 border border-emerald-800/60 rounded-lg px-2.5 py-1 text-xs text-slate-200"
              >
                <span className="font-bold text-emerald-300">{det.personA}</span>
                <span className="text-slate-500">↔</span>
                <span className="font-bold text-purple-300">{det.personB}</span>
                <span className="text-slate-400 font-mono text-[11px] bg-slate-900 px-1 rounded">
                  ({det.aToB} {det.bToA ? `| ${det.bToA}` : ""})
                </span>
                {det.context && (
                  <span className="text-[10px] text-amber-400 bg-amber-950/60 px-1 rounded">
                    {det.context}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inline Form: Add new relationship */}
      <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2 flex-wrap gap-2">
          <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            Thêm Cặp Xưng Hô Mới Giữa Hai Nhân Vật:
          </span>
          <div className="flex items-center gap-1 overflow-x-auto max-w-[65%] pb-0.5">
            <span className="text-[10px] text-slate-500 shrink-0 font-medium">Gợi ý nhanh:</span>
            {PRONOUN_PRESETS.slice(0, 5).map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setAToB(p.a);
                  setBToA(p.b);
                  if (!context) setContext(p.ctx);
                }}
                className="text-[10px] bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-emerald-300 px-2 py-0.5 rounded border border-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Pair Conflict Alert in form */}
        {existingPairConflict && (
          <div className="p-2.5 bg-amber-950/40 border border-amber-600/60 rounded-lg text-xs text-amber-200 flex items-center justify-between gap-2 animate-fadeIn">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Cặp giữa <strong className="text-white">"{existingPairConflict.personA}"</strong> và{" "}
                <strong className="text-white">"{existingPairConflict.personB}"</strong> đã tồn tại trong bảng (hiện tại:{" "}
                <code className="bg-slate-950 px-1 rounded text-amber-300">{existingPairConflict.aToB}</code>
                {existingPairConflict.bToA ? ` ↔ ${existingPairConflict.bToA}` : ""}). Nếu nhấn Lưu, hệ thống sẽ <strong>tự động cập nhật dòng này</strong> thay vì tạo thêm dòng trùng lặp!
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleStartEdit(existingPairConflict)}
              className="text-[11px] bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/50 px-2 py-0.5 rounded font-bold whitespace-nowrap cursor-pointer"
            >
              Mở sửa dòng này ➔
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
          {/* Person A */}
          <div className="sm:col-span-12 md:col-span-3 space-y-1">
            <label className="text-[10px] text-emerald-400 font-bold block flex items-center justify-between">
              <span>Nhân vật A:</span>
              <span className="text-slate-500 font-normal">Tên hoặc vai trò</span>
            </label>
            <div className="relative">
              <input
                type="text"
                list="characters-list-a"
                placeholder="Ví dụ: Thiên Hạ"
                value={personA}
                onChange={(e) => setPersonA(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-emerald-500 rounded px-2.5 py-1.5 text-xs text-slate-100 outline-none transition-colors"
              />
              <datalist id="characters-list-a">
                {availableCharacters.map((name, i) => (
                  <option key={i} value={name} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Person B */}
          <div className="sm:col-span-12 md:col-span-3 space-y-1">
            <label className="text-[10px] text-purple-400 font-bold block flex items-center justify-between">
              <span>Nhân vật B:</span>
              <span className="text-slate-500 font-normal">Tên hoặc vai trò</span>
            </label>
            <div className="relative">
              <input
                type="text"
                list="characters-list-b"
                placeholder="Ví dụ: Xích Hoa"
                value={personB}
                onChange={(e) => setPersonB(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-purple-500 rounded px-2.5 py-1.5 text-xs text-slate-100 outline-none transition-colors"
              />
              <datalist id="characters-list-b">
                {availableCharacters.map((name, i) => (
                  <option key={i} value={name} />
                ))}
              </datalist>
            </div>
          </div>

          {/* A xưng với B */}
          <div className="sm:col-span-12 md:col-span-3 space-y-1">
            <label className="text-[10px] text-amber-300 font-bold block">
              <span>A xưng với B:</span>
            </label>
            <input
              type="text"
              placeholder="Ví dụ: ta - nàng"
              value={aToB}
              onChange={(e) => setAToB(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-amber-500 rounded px-2.5 py-1.5 text-xs text-amber-200 font-semibold outline-none transition-colors"
            />
          </div>

          {/* B xưng với A (chiều ngược lại) */}
          <div className="sm:col-span-12 md:col-span-3 space-y-1">
            <label className="text-[10px] text-indigo-300 font-bold block">
              <span>B xưng lại với A:</span>
            </label>
            <input
              type="text"
              placeholder="Ví dụ: ta - chàng"
              value={bToA}
              onChange={(e) => setBToA(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-indigo-500 rounded px-2.5 py-1.5 text-xs text-indigo-200 font-semibold outline-none transition-colors"
            />
          </div>

          {/* Context / Bối cảnh */}
          <div className="sm:col-span-12 md:col-span-4 space-y-1">
            <label className="text-[10px] text-slate-400 font-medium block">
              Bối cảnh / Mối quan hệ:
            </label>
            <input
              type="text"
              placeholder="Ví dụ: Vợ chồng/Bạn lữ, Mẹ con, Bạn bè"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-slate-600 rounded px-2.5 py-1.5 text-xs text-slate-200 outline-none transition-colors"
            />
          </div>

          {/* Ghi chú thêm */}
          <div className="sm:col-span-12 md:col-span-6 space-y-1">
            <label className="text-[10px] text-slate-400 font-medium block">
              Ghi chú tâm lý / thái độ:
            </label>
            <input
              type="text"
              placeholder="Ví dụ: Khi thân mật xưng ta-nàng, lúc đùa giỡn..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-slate-600 rounded px-2.5 py-1.5 text-xs text-slate-200 outline-none transition-colors"
            />
          </div>

          {/* Button Submit */}
          <div className="sm:col-span-12 md:col-span-2 flex items-end">
            <button
              type="button"
              onClick={handleAddRelationship}
              disabled={!personA.trim() || !personB.trim() || !aToB.trim()}
              className="w-full flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold rounded py-2 text-xs transition-all cursor-pointer shadow-md shadow-emerald-950/20 active:scale-95"
            >
              {existingPairConflict ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Cập nhật cặp
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" /> Thêm cặp
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-slate-950/80 p-2.5 rounded-xl border border-slate-800/80">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              placeholder="Tìm theo tên nhân vật A, B hoặc cặp xưng hô..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 outline-none transition-colors"
            />
            {searchFilter && (
              <button
                type="button"
                onClick={() => setSearchFilter("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter by Character dropdown */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-slate-400 hidden sm:inline">Lọc nhân vật:</span>
            <select
              value={selectedCharFilter}
              onChange={(e) => setSelectedCharFilter(e.target.value)}
              className="bg-slate-900 border border-slate-800 focus:border-emerald-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none transition-colors"
            >
              <option value="all">Tất cả nhân vật ({relationships.length})</option>
              {availableCharacters.map((char, i) => (
                <option key={i} value={char}>
                  👤 {char}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Spreadsheet / Excel-style Table View */}
      <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/80 shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900/90 border-b border-slate-800 text-[11px] font-bold text-slate-300 tracking-wider uppercase">
                <th className="py-2.5 px-3 border-r border-slate-800/80 w-12 text-center text-slate-500">STT</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80 text-emerald-400">Nhân Vật A</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80 text-purple-400">Nhân Vật B</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80 text-amber-300">A xưng với B</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80 text-indigo-300">B xưng lại với A</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80 text-slate-300">Bối cảnh / Quan hệ</th>
                <th className="py-2.5 px-3 border-r border-slate-800/80 text-slate-400">Ghi chú</th>
                <th className="py-2.5 px-3 text-center w-24">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
              {filteredRelationships.length > 0 ? (
                filteredRelationships.map((rel, index) => {
                  const isEditing = editingId === rel.id;

                  if (isEditing) {
                    return (
                      <tr key={rel.id} className="bg-slate-900/90 border-2 border-emerald-500/80 animate-fadeIn">
                        <td className="py-2 px-3 text-center text-slate-400">{index + 1}</td>
                        <td className="py-2 px-3 border-r border-slate-800/80">
                          <input
                            type="text"
                            value={editPersonA}
                            onChange={(e) => setEditPersonA(e.target.value)}
                            className="w-full bg-slate-950 border border-emerald-500/80 rounded px-2 py-1 text-xs text-white outline-none font-sans font-bold"
                          />
                        </td>
                        <td className="py-2 px-3 border-r border-slate-800/80">
                          <input
                            type="text"
                            value={editPersonB}
                            onChange={(e) => setEditPersonB(e.target.value)}
                            className="w-full bg-slate-950 border border-purple-500/80 rounded px-2 py-1 text-xs text-white outline-none font-sans font-bold"
                          />
                        </td>
                        <td className="py-2 px-3 border-r border-slate-800/80">
                          <input
                            type="text"
                            value={editAToB}
                            onChange={(e) => setEditAToB(e.target.value)}
                            className="w-full bg-slate-950 border border-amber-500/80 rounded px-2 py-1 text-xs text-amber-200 outline-none font-semibold"
                          />
                        </td>
                        <td className="py-2 px-3 border-r border-slate-800/80">
                          <input
                            type="text"
                            value={editBToA}
                            onChange={(e) => setEditBToA(e.target.value)}
                            className="w-full bg-slate-950 border border-indigo-500/80 rounded px-2 py-1 text-xs text-indigo-200 outline-none font-semibold"
                          />
                        </td>
                        <td className="py-2 px-3 border-r border-slate-800/80">
                          <input
                            type="text"
                            value={editContext}
                            onChange={(e) => setEditContext(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 outline-none font-sans"
                          />
                        </td>
                        <td className="py-2 px-3 border-r border-slate-800/80">
                          <input
                            type="text"
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-300 outline-none font-sans"
                          />
                        </td>
                        <td className="py-2 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(rel.id)}
                              className="p-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded transition-colors"
                              title="Lưu dòng này"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition-colors"
                              title="Hủy"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr
                      key={rel.id}
                      className="hover:bg-slate-900/40 transition-colors group"
                    >
                      <td className="py-2 px-3 text-center text-slate-500">{index + 1}</td>
                      <td className="py-2.5 px-3 border-r border-slate-800/60 font-sans font-bold text-emerald-300">
                        {rel.personA}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-800/60 font-sans font-bold text-purple-300">
                        {rel.personB}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-800/60 font-mono text-amber-200 font-bold bg-amber-950/20">
                        {rel.aToB}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-800/60 font-mono text-indigo-200 font-bold bg-indigo-950/20">
                        {rel.bToA || <span className="text-slate-600 font-normal italic font-sans">Chưa gán</span>}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-800/60 font-sans text-slate-300">
                        {rel.context ? (
                          <span className="inline-block bg-slate-900 px-2 py-0.5 rounded border border-slate-800 text-[10px]">
                            {sanitizeVietnameseNote(rel.context) || rel.context}
                          </span>
                        ) : (
                          <span className="text-slate-600 italic">--</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 border-r border-slate-800/60 font-sans text-slate-400 text-[11px]">
                        {rel.note ? (
                          <span>{sanitizeVietnameseNote(rel.note) || rel.note}</span>
                        ) : (
                          <span className="text-slate-600 italic">--</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="flex items-center justify-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            disabled={!rel.bToA}
                            onClick={() => handleSwapRoles(rel.id)}
                            className="p-1 text-slate-400 enabled:hover:text-amber-400 rounded enabled:hover:bg-slate-900 transition-colors disabled:opacity-30"
                            title="Đảo chiều người nói A ↔ B"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(rel)}
                            className="p-1 text-slate-400 hover:text-emerald-400 rounded hover:bg-slate-900 transition-colors cursor-pointer"
                            title="Chỉnh sửa dòng này"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(rel.id)}
                            className="p-1 text-slate-400 hover:text-rose-400 rounded hover:bg-slate-900 transition-colors cursor-pointer"
                            title="Xóa cặp xưng hô này"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500 font-sans">
                    <div className="max-w-md mx-auto space-y-2">
                      <FileSpreadsheet className="w-8 h-8 text-slate-600 mx-auto" />
                      <p className="text-xs text-slate-400 font-semibold">
                        {relationships.length === 0
                          ? "Chưa có cặp xưng hô nào trong ma trận của bộ truyện này."
                          : "Không tìm thấy cặp xưng hô nào khớp với từ khóa tìm kiếm."}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Hãy nhập cặp nhân vật ở biểu mẫu phía trên hoặc bấm "Dán từ Excel" để đưa danh sách bảng vào nhanh chóng!
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Paste from Excel / Google Sheets / Text Table */}
      {showPasteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
            {/* Modal Header */}
            <div className="p-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg">
                  <ClipboardPaste className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Dán Danh Sách Bảng Từ Excel / Google Sheets / Văn Bản</h3>
                  <p className="text-[11px] text-slate-400">
                    Tự động phân tích các cột và tự động khử trùng lặp 2 chiều (A ↔ B)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowPasteModal(false);
                  setPasteRawText("");
                }}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 space-y-3 flex-1 overflow-y-auto">
              <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 text-[11px] text-slate-300 space-y-1">
                <p className="font-semibold text-emerald-300">💡 Bạn chỉ cần copy các dòng trong Excel hoặc bảng văn bản rồi dán thẳng vào ô bên dưới:</p>
                <p className="text-slate-400">
                  Hệ thống hỗ trợ cả định dạng cách nhau bằng dấu Tab, dấu phẩy (CSV) hoặc dấu gạch đứng (|), có thể có cột STT hoặc không có cột STT. Mọi cặp trùng lặp ngược chiều như (Thiên Hạ ↔ Xích Hoa) sẽ tự động gom thành 1 dòng duy nhất!
                </p>
              </div>

              <textarea
                value={pasteRawText}
                onChange={(e) => setPasteRawText(e.target.value)}
                placeholder={`Ví dụ dán vào đây:\n1\tThiên Hạ\tTrường Sinh\tta - ngươi\tta - ngươi\tBạn bè\n4\tThiên Hạ\tXích Hoa\tta - nàng\tta - chàng\tVợ chồng\n11\tXích Hoa\tThiên Hạ\tta - nàng\tta - nàng\tVợ chồng (sẽ tự động hợp nhất)`}
                rows={10}
                className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 text-slate-100 rounded-xl p-3 text-xs font-mono outline-none leading-relaxed"
              />
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-mono">
                {pasteRawText.split(/\r?\n/).filter(l => l.trim()).length} dòng đã nhập
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowPasteModal(false);
                    setPasteRawText("");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  onClick={() => parseAndApplyPastedText(pasteRawText)}
                  disabled={!pasteRawText.trim()}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold shadow-md shadow-emerald-950/30 cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Phân Tích & Hợp Nhất Vào Bảng</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
