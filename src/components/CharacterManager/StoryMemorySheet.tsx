import { useEffect, useId, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Merge, Pencil, Plus, Search, Settings2, Trash2, Undo2, X } from "lucide-react";
import { CharacterMergeSuggestions, detectMergeSuggestions } from "../CharacterMergeSuggestions";
import type { CharacterMerge } from "../../translationMemory";
import {
  getCanonicalPairKey, isBarePronoun, isKinshipOrHonorificTerm, memoryKey, normalizeAliases,
  resolveCharacter, STORY_TERM_KINDS, type CharacterName, type CharacterRelationship, type Story, type StoryTerm
} from "../../types";

export type MemorySheet = "people" | "relationships" | "glossary";
type Row = { id: string; cells: string[]; display?: string[]; person?: CharacterName };
type Draft = { row: Row | null; cells: string[] };

function SheetRowDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} className="profile-dialog" aria-labelledby={titleId} onCancel={(event) => {
      event.preventDefault();
      onClose();
    }} onKeyDown={(event) => {
      event.stopPropagation();
      if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
    }}>
      <div className="profile-dialog-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="quiet-button" aria-label="Đóng" onClick={onClose}><X size={17} /></button>
      </div>
      {children}
    </dialog>
  );
}

const SHEETS = {
  people: { label: "Nhân vật", columns: ["RAW", "Tên Việt", "Ngôi ba", "Vai trò", "Biệt danh", "Ghi chú"] },
  relationships: { label: "Xưng hô", columns: ["Nhân vật A", "Nhân vật B", "A → B", "B → A", "Ngôi ba A", "Ngôi ba B", "Bối cảnh", "Ghi chú"] },
  glossary: { label: "Thuật ngữ truyện", columns: ["RAW", "Tiếng Việt", "Loại", "Ghi chú"] }
} as const;

const PLACEHOLDERS: Record<MemorySheet, string[]> = {
  people: ["陈渊", "Trần Uyên", "hắn / chàng ấy", "Vai trò", "Tên khác, phân cách bằng phẩy", ""],
  relationships: ["", "", "ta - nàng", "ta - chàng", "hắn / chàng ấy", "nàng ấy", "Ví dụ: Vợ chồng", ""],
  glossary: ["灵者大学", "Đại học Linh Giả", "", ""]
};

const PAGE_SIZE = 40;
type ArraySetter<T> = Dispatch<SetStateAction<T[]>>;

interface Props {
  sheet: MemorySheet;
  onSheetChange: (sheet: MemorySheet) => void;
  onManageProfiles: () => void;
  stories: Story[];
  activeStoryId: string;
  setActiveStoryId: (id: string) => void;
  people: CharacterName[];
  relationships: CharacterRelationship[];
  glossary: StoryTerm[];
  setPeople: ArraySetter<CharacterName>;
  setRelationships: ArraySetter<CharacterRelationship>;
  setGlossary: ArraySetter<StoryTerm>;
  onMovePersonToTerm: (person: CharacterName, kind: StoryTerm["kind"]) => void;
  onMovePersonToHonorific: (person: CharacterName) => void;
  autoSave: boolean;
  setAutoSave: (value: boolean) => void;
  detectedCount: number;
  onApplyDetected: () => void;
  detectedPeople: CharacterName[];
  onSaveDetectedPerson: (person: CharacterName) => void;
  onMergeCharacters: (merges: CharacterMerge[]) => number;
  onUndoMerge?: () => void;
  originalInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function StoryMemorySheet({
  sheet, onSheetChange, onManageProfiles, stories, activeStoryId, setActiveStoryId, people, relationships, glossary, setPeople,
  setRelationships, setGlossary, onMovePersonToTerm, onMovePersonToHonorific, autoSave, setAutoSave, detectedCount, onApplyDetected,
  detectedPeople, onSaveDetectedPerson, onMergeCharacters, onUndoMerge, originalInputRef
}: Props) {
  const mergePanelId = useId();
  const [showMerge, setShowMerge] = useState(false);
  const [query, setQuery] = useState("");
  const [termKind, setTermKind] = useState<"all" | StoryTerm["kind"]>("all");
  const [page, setPage] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
  const [moveKind, setMoveKind] = useState<StoryTerm["kind"] | null>(null);
  const [notice, setNotice] = useState("");
  const columns: readonly string[] = SHEETS[sheet].columns;
  const duplicateCount = useMemo(
    () => (sheet === "people" ? detectMergeSuggestions(people).length : 0),
    [sheet, people]
  );

  const rows = useMemo<Row[]>(() => {
    if (sheet === "people") {
      return people.map((person, index) => {
        const { original, mapped, thirdPerson, role, aliases, note } = person;
        return {
          id: `${index}:${original}`,
          person,
          cells: [original, mapped, thirdPerson || "", role || "", aliases?.join(", ") || "", note || ""]
        };
      });
    }
    if (sheet === "glossary") {
      return glossary.map(({ original, mapped, kind, note }) => ({
        id: original, cells: [original, mapped, kind, note || ""],
        display: [original, mapped, STORY_TERM_KINDS[kind], note || ""]
      }));
    }
    const peopleByOriginal = new Map(people.map((person) => [memoryKey(person.original), person]));
    return relationships.map((row) => {
      const a = row.personAOriginal ? peopleByOriginal.get(memoryKey(row.personAOriginal)) : resolveCharacter(people, row.personA);
      const b = row.personBOriginal ? peopleByOriginal.get(memoryKey(row.personBOriginal)) : resolveCharacter(people, row.personB);
      const cells = [a?.original || row.personAOriginal || row.personA, b?.original || row.personBOriginal || row.personB,
        row.aToB, row.bToA || "", a?.thirdPerson || "", b?.thirdPerson || "", row.context || "", row.note || ""];
      return { id: row.id, cells, display: [a?.mapped || row.personA, b?.mapped || row.personB, ...cells.slice(2)] };
    });
  }, [sheet, people, relationships, glossary]);

  const filtered = useMemo(() => {
    const keyword = memoryKey(query);
    return rows.filter((row) => (sheet !== "glossary" || termKind === "all" || row.cells[2] === termKind) &&
      (!keyword || [...row.cells, ...(row.display || [])].some((cell) => memoryKey(cell).includes(keyword)))
    );
  }, [rows, query, sheet, termKind]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);

  function selectSheet(next: MemorySheet) {
    if (next === sheet) return;
    onSheetChange(next);
    setShowMerge(false);
    setDraft(null);
    setQuery("");
    setTermKind("all");
    setPage(0);
    setNotice("");
  }

  function startDraft(row?: Row) {
    const cells = row ? [...row.cells] : columns.map(() => "");
    if (!row && sheet === "glossary") cells[2] = termKind === "all" ? "other" : termKind;
    setShowMerge(false);
    setDraft({ row: row ?? null, cells });
    setDraftError("");
    setMoveKind(null);
    setNotice("");
  }

  function updateField(index: number, value: string) {
    setDraft((current) => {
      if (!current) return current;
      const cells = [...current.cells];
      cells[index] = value;
      if (sheet === "relationships" && index < 2) cells[index + 4] = resolveCharacter(people, value)?.thirdPerson || "";
      return { ...current, cells };
    });
  }

  function saveDraft() {
    if (!draft) return;
    const originalRow = draft.row;
    const [first, second, third, fourth, fifth, sixth, seventh, eighth] = draft.cells.map((value) => value.trim());
    if (!first || !second) {
      setDraftError(sheet === "relationships" ? "Chọn cả hai nhân vật." : "Nhập từ gốc và cách dịch tiếng Việt.");
      return;
    }

    if (sheet === "people") {
      const previous = originalRow?.person;
      const aliases = normalizeAliases([...fifth.split(/[,，、]/), ...(previous && previous.original !== first ? [previous.original] : [])], first);
      const changedNames = [first, second].filter((value, index) =>
        memoryKey(value) !== memoryKey(index === 0 ? previous?.original : previous?.mapped));
      if (changedNames.some((value) => isBarePronoun(value) || isKinshipOrHonorificTerm(value))) {
        setDraftError("Từ xưng hô/thân tộc (cha, mẹ, daddy...) hoặc đại từ không lưu ở bảng Nhân vật.");
        return;
      }
      const savedNames = new Set(previous ? [previous.original, ...(previous.aliases || [])].map(memoryKey) : []);
      const names = new Set([first, ...aliases].map(memoryKey).filter((key) => !savedNames.has(key)));
      if (people.some((person) => person !== previous && [person.original, ...(person.aliases || [])]
        .some((value) => names.has(memoryKey(value))))) {
        setDraftError("Tên gốc hoặc biệt danh này đã thuộc một nhân vật khác.");
        return;
      }
      const person: CharacterName = {
        ...previous,
        original: first, mapped: second, thirdPerson: third || undefined, role: fourth || undefined,
        aliases, note: sixth || undefined, source: "manual",
        mappedManuallyEdited: true, roleManuallyEdited: Boolean(previous?.roleManuallyEdited) || fourth !== (previous?.role || ""),
        aliasesManuallyEdited: Boolean(previous?.aliasesManuallyEdited) || aliases.join(", ") !== (previous?.aliases?.join(", ") || ""),
        thirdPersonManuallyEdited: Boolean(previous?.thirdPersonManuallyEdited) || third !== (previous?.thirdPerson || "")
      };
      setPeople((current) => previous ? current.map((item) => item === previous ? person : item) : [...current, person]);
    } else if (sheet === "relationships") {
      const a = resolveCharacter(people, first);
      const b = resolveCharacter(people, second);
      if (memoryKey(first) === memoryKey(second) || (a && a === b)) {
        setDraftError("A và B phải là hai nhân vật khác nhau.");
        return;
      }
      if (!third && !fourth) {
        setDraftError("Nhập ít nhất một chiều xưng hô.");
        return;
      }
      const key = getCanonicalPairKey(a?.original || first, b?.original || second);
      if (relationships.some((row) => row.id !== originalRow?.id &&
          getCanonicalPairKey(row.personAOriginal || row.personA, row.personBOriginal || row.personB) === key)) {
        setDraftError("Cặp này đã có trong bảng. Hãy sửa dòng hiện có.");
        return;
      }
      if ((a && fifth !== (a.thirdPerson || "")) || (b && sixth !== (b.thirdPerson || ""))) {
        setPeople((current) => current.map((person) => {
          const value = person.original === a?.original ? fifth : person.original === b?.original ? sixth : undefined;
          return value === undefined || value === (person.thirdPerson || "") ? person
            : { ...person, thirdPerson: value || undefined, thirdPersonManuallyEdited: true };
        }));
      }
      // A single known direction is stored as A → B.
      const previous = relationships.find((item) => item.id === originalRow?.id);
      const sameDirection = previous && memoryKey(previous.personAOriginal || previous.personA) === memoryKey(a?.original || first) &&
        memoryKey(previous.personBOriginal || previous.personB) === memoryKey(b?.original || second);
      const row: CharacterRelationship = {
        id: originalRow?.id || crypto.randomUUID?.() || `rel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        personA: third ? a?.mapped || first : b?.mapped || second,
        personB: third ? b?.mapped || second : a?.mapped || first,
        personAOriginal: third ? a?.original : b?.original,
        personBOriginal: third ? b?.original : a?.original,
        aToB: third || fourth, bToA: third && fourth ? fourth : undefined,
        reverseManuallyCleared: Boolean(third && !fourth && sameDirection && (previous.bToA || previous.reverseManuallyCleared)) || undefined,
        context: seventh || undefined, note: eighth || undefined, source: "manual"
      };
      setRelationships((current) => originalRow ? current.map((item) => item.id === originalRow.id ? row : item) : [...current, row]);
    } else {
      if (isBarePronoun(first)) {
        setDraftError("Cách gọi riêng của nhân vật được lưu ở cột Ngôi ba.");
        return;
      }
      if (glossary.some((term) => term.original !== originalRow?.id && memoryKey(term.original) === memoryKey(first))) {
        setDraftError("Từ gốc này đã có trong bảng thuật ngữ.");
        return;
      }
      const term: StoryTerm = { original: first, mapped: second, kind: third as StoryTerm["kind"], note: fourth || undefined, source: "manual" };
      setGlossary((current) => originalRow ? current.map((item) => item.original === originalRow.id ? term : item) : [...current, term]);
    }
    if (sheet === "glossary" && termKind !== "all" && termKind !== third) setTermKind("all");
    if (!originalRow) {
      setQuery("");
      setPage(Math.floor(rows.length / PAGE_SIZE));
    }
    setDraft(null);
    setNotice("Đã lưu thay đổi.");
  }

  function removeRow(row: Row) {
    if (sheet === "people") {
      setPeople((current) => current.filter((person) => person !== row.person));
    }
    else if (sheet === "relationships") setRelationships((current) => current.filter((item) => item.id !== row.id));
    else setGlossary((current) => current.filter((term) => term.original !== row.id));
    setDeleteTarget(null);
    setNotice("Đã xóa dòng.");
  }

  function editCell(value: string, index: number) {
    if (sheet === "glossary" && index === 2) {
      return <select aria-label={columns[index]} value={value} onChange={(event) => updateField(index, event.target.value)}>
        {Object.entries(STORY_TERM_KINDS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>;
    }
    if (sheet === "relationships" && index < 2) {
      return <select aria-label={columns[index]} value={value} autoFocus={index === 0} onChange={(event) => updateField(index, event.target.value)}>
        <option value="">Chọn nhân vật</option>
        {value && !people.some((person) => person.original === value) && <option value={value}>{value}</option>}
        {people.map((person) => <option key={person.original} value={person.original}>{person.mapped} · {person.original}</option>)}
      </select>;
    }
    const disabled = sheet === "relationships" && (index === 4 || index === 5) &&
      !resolveCharacter(people, draft?.cells[index - 4] || "");
    return <input aria-label={columns[index]} value={value} disabled={disabled} placeholder={PLACEHOLDERS[sheet][index]}
      lang={index === 0 ? "zh" : undefined} autoFocus={index === (sheet === "people" && draft?.row ? 1 : 0)}
      onChange={(event) => updateField(index, event.target.value)} />;
  }

  return (
    <section className="story-sheet translation-board" aria-label="Bảng bộ nhớ truyện">
      <div className="sheet-topbar">
        <div className="sheet-profile-control">
          <label className="sheet-profile"><BookOpen size={17} aria-hidden="true" /> Hồ sơ truyện
            <select value={activeStoryId} disabled={Boolean(draft)} onChange={(event) => setActiveStoryId(event.target.value)}>
              {stories.map((story) => <option key={story.id} value={story.id}>{story.name}</option>)}
            </select>
          </label>
          <button type="button" className="sheet-button" aria-label="Quản lý hồ sơ truyện" aria-haspopup="dialog"
            disabled={Boolean(draft)} onClick={onManageProfiles}>
            <Settings2 size={15} /> Quản lý
          </button>
        </div>
        <label className="sheet-autosave"><input type="checkbox" checked={autoSave} onChange={(event) => setAutoSave(event.target.checked)} /> Tự lưu mục AI phát hiện</label>
        {!autoSave && detectedCount > 0 && <button type="button" className="sheet-button" disabled={Boolean(draft)} onClick={onApplyDetected}>Lưu {detectedCount} mục đã phát hiện</button>}
      </div>
      <nav className="studio-nav sheet-tabs" aria-label="Trang tính">
        {(Object.keys(SHEETS) as MemorySheet[]).map((key) => <button type="button" key={key}
          aria-pressed={key === sheet} disabled={Boolean(draft)} onClick={() => selectSheet(key)}>
          {SHEETS[key].label} <span>{key === "people" ? people.length : key === "relationships" ? relationships.length : glossary.length}</span>
        </button>)}
      </nav>
      <div className="sheet-tools">
        <label><Search size={15} /><input type="search" aria-label="Tìm trong bảng" placeholder="Tìm tên, từ gốc hoặc ghi chú…"
          ref={originalInputRef} value={query} disabled={Boolean(draft)}
          onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label>
        <div className="sheet-tool-actions">
          {sheet === "glossary" && <select aria-label="Lọc loại thuật ngữ" value={termKind} onChange={(event) => {
            setTermKind(event.target.value as typeof termKind);
            setPage(0);
          }}>
            <option value="all">Tất cả thuật ngữ</option>
            {Object.entries(STORY_TERM_KINDS).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
          </select>}
          {sheet === "people" && <>
            {onUndoMerge && <button type="button" className="sheet-button" disabled={Boolean(draft)} onClick={() => {
              onUndoMerge();
              setNotice("Đã hoàn tác lần hợp nhất gần nhất.");
            }}><Undo2 size={15} /> Hoàn tác gộp</button>}
            <button type="button" className="sheet-button" disabled={Boolean(draft)} aria-expanded={showMerge}
              aria-controls={mergePanelId} onClick={() => setShowMerge((open) => !open)}>
              <Merge size={15} /> Gộp tên trùng{duplicateCount > 0 ? ` (${duplicateCount})` : ""}
            </button>
          </>}
          <button type="button" className="primary-button" disabled={Boolean(draft)} onClick={() => startDraft()}><Plus size={15} /> Thêm dòng</button>
        </div>
      </div>
      {sheet === "people" && <div id={mergePanelId} hidden={!showMerge}>
        {showMerge && <CharacterMergeSuggestions characterNames={people} onMerge={(merges) => {
          const count = onMergeCharacters(merges);
          if (!count) return 0;
          setNotice(`Đã gộp ${count} cặp nhân vật.`);
          setQuery("");
          setPage(0);
          return count;
        }} />}
      </div>}
      <div className="sheet-scroll" tabIndex={0} aria-label="Bảng có thể cuộn ngang">
        <table className={`sheet-grid sheet-${sheet}`}>
          <thead>
            <tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}<th scope="col" className="sheet-row-actions">Thao tác</th></tr>
          </thead>
          <tbody>
            {filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map((row) => (
                <tr key={row.id}>
                  {(row.display || row.cells).map((cell, index) => <td key={columns[index]} lang={sheet !== "relationships" && index === 0 ? "zh" : undefined}>{cell || <span className="sheet-empty-cell">—</span>}</td>)}
                  <td className="sheet-row-actions"><div className="sheet-actions">
                    <button type="button" disabled={Boolean(draft)} aria-label={`Sửa ${sheet === "relationships" ? row.display?.slice(0, 2).join(" ↔ ") : row.cells[1]}`} onClick={() => startDraft(row)}><Pencil size={14} /></button>
                    <button type="button" disabled={Boolean(draft)} aria-label={`Xóa ${sheet === "relationships" ? row.display?.slice(0, 2).join(" ↔ ") : row.cells[1]}`} onClick={() => setDeleteTarget(row)}><Trash2 size={14} /></button>
                  </div></td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {draft && <SheetRowDialog title={`${draft.row ? "Sửa" : "Thêm"} ${SHEETS[sheet].label.toLowerCase()}`} onClose={() => setDraft(null)}>
        {moveKind && draft.row?.person ? (
          <div className="sheet-entry-form">
            <p className="sheet-entry-wide">Chuyển “{draft.row.person.mapped}” sang Thuật ngữ truyện. Các cặp xưng hô của dòng này sẽ được dọn khi không còn nhân vật liên kết.</p>
            <label>Loại thuật ngữ
              <select value={moveKind} autoFocus onChange={(event) => setMoveKind(event.target.value as StoryTerm["kind"])}>
                {Object.entries(STORY_TERM_KINDS).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
              </select>
            </label>
            <div className="profile-actions sheet-entry-wide">
              <button type="button" className="sheet-button" onClick={() => setMoveKind(null)}>Quay lại</button>
              <button type="button" className="primary-button" onClick={() => {
                const person = draft.row?.person;
                if (!person) return;
                onMovePersonToTerm(person, moveKind);
                selectSheet("glossary");
                setQuery(person.original);
                setTermKind(moveKind);
                setNotice("Đã chuyển dòng sang Thuật ngữ truyện.");
              }}>Xác nhận chuyển</button>
            </div>
          </div>
        ) : (
          <div className="sheet-entry-form" onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement) {
              event.preventDefault();
              saveDraft();
            }
          }}>
            {draft.cells.map((value, index) => <label key={columns[index]}>{columns[index]}{editCell(value, index)}</label>)}
            {draftError && <p role="alert" className="profile-storage-error sheet-entry-wide">{draftError}</p>}
            <div className="sheet-entry-actions sheet-entry-wide">
              {draft.row?.person && (
                <div className="profile-actions">
                  <button type="button" className="sheet-button" onClick={() => {
                    const original = memoryKey(draft.row?.person?.original);
                    setMoveKind(glossary.find((term) => memoryKey(term.original) === original)?.kind || "item");
                  }}>Chuyển sang thuật ngữ</button>
                  <button type="button" className="sheet-button" onClick={() => {
                    const person = draft.row?.person;
                    if (!person) return;
                    onMovePersonToHonorific(person);
                    setDraft(null);
                    setNotice(`Đã chuyển “${person.mapped}” sang Danh xưng.`);
                  }}>Chuyển sang Danh xưng</button>
                </div>
              )}
              <div className="profile-actions">
                <button type="button" className="sheet-button" onClick={() => setDraft(null)}>Hủy</button>
                <button type="button" className="primary-button" onClick={saveDraft}>Lưu dòng</button>
              </div>
            </div>
          </div>
        )}
      </SheetRowDialog>}
      {deleteTarget && <SheetRowDialog title="Xóa dòng" onClose={() => setDeleteTarget(null)}>
        <div className="profile-confirm">
          <p>Xóa “{sheet === "relationships" ? deleteTarget.display?.slice(0, 2).join(" ↔ ") : deleteTarget.cells[1]}” khỏi bảng?</p>
          {sheet === "people" && <p>Các cặp xưng hô không còn nhân vật liên kết cũng sẽ được dọn.</p>}
          <div className="profile-actions">
            <button type="button" className="sheet-button" autoFocus onClick={() => setDeleteTarget(null)}>Giữ lại</button>
            <button type="button" className="primary-button profile-danger-action" onClick={() => removeRow(deleteTarget)}>Xác nhận xóa</button>
          </div>
        </div>
      </SheetRowDialog>}
      {!filtered.length && !draft && <p className="sheet-empty">
        {query || (sheet === "glossary" && termKind !== "all") ? "Không tìm thấy dòng phù hợp." : "Chưa có mục nào. Bạn có thể thêm dòng hoặc lưu các mục AI phát hiện khi dịch."}
      </p>}
      <div className="sheet-footer">
        <span role="status">{notice || (filtered.length ? `${filtered.length} dòng` : "")}</span>
        <span className="sheet-scroll-hint">Cuộn ngang để xem thêm cột</span>
        {pages > 1 && <div className="sheet-actions">
          <button type="button" aria-label="Trang trước" disabled={currentPage === 0 || Boolean(draft)} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} /></button>
          <span>{currentPage + 1} / {pages}</span>
          <button type="button" aria-label="Trang sau" disabled={currentPage + 1 === pages || Boolean(draft)} onClick={() => setPage(currentPage + 1)}><ChevronRight size={16} /></button>
        </div>}
      </div>
      {sheet === "people" && !autoSave && detectedPeople.length > 0 && (
        <details className="sheet-detected">
          <summary>Nhân vật AI phát hiện ({detectedPeople.length})</summary>
          <ul>
            {detectedPeople.map((person) => <li key={person.original}>
              <span>{person.mapped} · {person.original}</span>
              <button type="button" className="sheet-button" disabled={Boolean(draft)}
                aria-label={`Lưu nhân vật ${person.mapped}`} onClick={() => onSaveDetectedPerson(person)}>Lưu</button>
            </li>)}
          </ul>
        </details>
      )}
    </section>
  );
}
