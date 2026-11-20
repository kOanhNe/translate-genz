import { Fragment, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2 } from "lucide-react";
import {
  getCanonicalPairKey, isBarePronoun, isKinshipOrHonorificTerm, memoryKey, normalizeAliases,
  resolveCharacter, STORY_TERM_KINDS, type CharacterName, type CharacterRelationship, type Story, type StoryTerm
} from "../../types";

type Sheet = "people" | "relationships" | "glossary";
type Row = { id: string; cells: string[]; display?: string[] };
type Draft = { id: string | null; cells: string[] };

const SHEETS = {
  people: { label: "Nhân vật", columns: ["RAW", "Tên Việt", "Ngôi ba", "Vai trò", "Biệt danh", "Ghi chú"] },
  relationships: { label: "Xưng hô", columns: ["Nhân vật A", "Nhân vật B", "A → B", "B → A", "Ngôi ba A", "Ngôi ba B", "Bối cảnh", "Ghi chú"] },
  glossary: { label: "Thuật ngữ truyện", columns: ["RAW", "Tiếng Việt", "Loại", "Ghi chú"] }
} as const;

const PLACEHOLDERS: Record<Sheet, string[]> = {
  people: ["陈渊", "Trần Uyên", "hắn / chàng ấy", "Vai trò", "Tên khác, phân cách bằng phẩy", ""],
  relationships: ["", "", "ta - nàng", "ta - chàng", "hắn / chàng ấy", "nàng ấy", "Ví dụ: Vợ chồng", ""],
  glossary: ["灵者大学", "Đại học Linh Giả", "", ""]
};

const PAGE_SIZE = 40;
type ArraySetter<T> = Dispatch<SetStateAction<T[]>>;

interface Props {
  stories: Story[];
  activeStoryId: string;
  setActiveStoryId: (id: string) => void;
  people: CharacterName[];
  relationships: CharacterRelationship[];
  glossary: StoryTerm[];
  setPeople: ArraySetter<CharacterName>;
  setRelationships: ArraySetter<CharacterRelationship>;
  setGlossary: ArraySetter<StoryTerm>;
  autoSave: boolean;
  setAutoSave: (value: boolean) => void;
  detectedCount: number;
  onApplyDetected: () => void;
  originalInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function StoryMemorySheet({
  stories, activeStoryId, setActiveStoryId, people, relationships, glossary, setPeople,
  setRelationships, setGlossary, autoSave, setAutoSave, detectedCount, onApplyDetected, originalInputRef
}: Props) {
  const [sheet, setSheet] = useState<Sheet>("people");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [notice, setNotice] = useState("");
  const columns: readonly string[] = SHEETS[sheet].columns;

  const rows = useMemo<Row[]>(() => {
    if (sheet === "people") {
      return people.map(({ original, mapped, thirdPerson, role, aliases, note }) => ({
        id: original,
        cells: [original, mapped, thirdPerson || "", role || "", aliases?.join(", ") || "", note || ""]
      }));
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
    return !keyword ? rows : rows.filter((row) =>
      [...row.cells, ...(row.display || [])].some((cell) => memoryKey(cell).includes(keyword))
    );
  }, [rows, query]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);

  function selectSheet(next: Sheet) {
    setSheet(next);
    setDraft(null);
    setQuery("");
    setPage(0);
    setNotice("");
  }

  function startDraft(row?: Row) {
    const cells = row ? [...row.cells] : columns.map(() => "");
    if (!row && sheet === "glossary") cells[2] = "other";
    setDraft({ id: row?.id ?? null, cells });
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
    const [first, second, third, fourth, fifth, sixth, seventh, eighth] = draft.cells.map((value) => value.trim());
    if (!first || !second) {
      setNotice(sheet === "relationships" ? "Chọn cả hai nhân vật." : "Nhập từ gốc và cách dịch tiếng Việt.");
      return;
    }

    if (sheet === "people") {
      const previous = people.find((person) => person.original === draft.id);
      const aliases = normalizeAliases([...fifth.split(/[,，、]/), ...(previous && previous.original !== first ? [previous.original] : [])], first);
      if ([first, ...aliases].some((value) => isBarePronoun(value) || isKinshipOrHonorificTerm(value))) {
        setNotice("Dùng tên riêng cho cột RAW. Đại từ thuộc cột Ngôi ba.");
        return;
      }
      const names = new Set([first, ...aliases].map(memoryKey));
      if (people.some((person) => person !== previous && [person.original, ...(person.aliases || [])]
        .some((value) => names.has(memoryKey(value))))) {
        setNotice("Tên gốc hoặc biệt danh này đã thuộc một nhân vật khác.");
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
      setPeople((current) => previous ? current.map((item) => item.original === previous.original ? person : item) : [...current, person]);
    } else if (sheet === "relationships") {
      const a = resolveCharacter(people, first);
      const b = resolveCharacter(people, second);
      if (memoryKey(first) === memoryKey(second) || (a && a === b)) {
        setNotice("A và B phải là hai nhân vật khác nhau.");
        return;
      }
      if (!third && !fourth) {
        setNotice("Nhập ít nhất một chiều xưng hô.");
        return;
      }
      const key = getCanonicalPairKey(a?.original || first, b?.original || second);
      if (relationships.some((row) => row.id !== draft.id &&
          getCanonicalPairKey(row.personAOriginal || row.personA, row.personBOriginal || row.personB) === key)) {
        setNotice("Cặp này đã có trong bảng. Hãy sửa dòng hiện có.");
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
      const previous = relationships.find((item) => item.id === draft.id);
      const sameDirection = previous && memoryKey(previous.personAOriginal || previous.personA) === memoryKey(a?.original || first) &&
        memoryKey(previous.personBOriginal || previous.personB) === memoryKey(b?.original || second);
      const row: CharacterRelationship = {
        id: draft.id || crypto.randomUUID?.() || `rel-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        personA: third ? a?.mapped || first : b?.mapped || second,
        personB: third ? b?.mapped || second : a?.mapped || first,
        personAOriginal: third ? a?.original : b?.original,
        personBOriginal: third ? b?.original : a?.original,
        aToB: third || fourth, bToA: third && fourth ? fourth : undefined,
        reverseManuallyCleared: Boolean(third && !fourth && sameDirection && (previous.bToA || previous.reverseManuallyCleared)) || undefined,
        context: seventh || undefined, note: eighth || undefined, source: "manual"
      };
      setRelationships((current) => draft.id ? current.map((item) => item.id === draft.id ? row : item) : [...current, row]);
    } else {
      if (isBarePronoun(first)) {
        setNotice("Cách gọi riêng của nhân vật được lưu ở cột Ngôi ba.");
        return;
      }
      if (glossary.some((term) => term.original !== draft.id && memoryKey(term.original) === memoryKey(first))) {
        setNotice("Từ gốc này đã có trong bảng thuật ngữ.");
        return;
      }
      const term: StoryTerm = { original: first, mapped: second, kind: third as StoryTerm["kind"], note: fourth || undefined, source: "manual" };
      setGlossary((current) => draft.id ? current.map((item) => item.original === draft.id ? term : item) : [...current, term]);
    }
    setDraft(null);
    setNotice("Đã lưu thay đổi.");
  }

  function removeRow(row: Row) {
    const name = sheet === "relationships" ? row.display?.slice(0, 2).join(" ↔ ") : row.cells[1];
    const related = sheet === "people" ? " và các cặp xưng hô liên quan" : "";
    if (!window.confirm(`Xóa “${name}”${related}?`)) return;
    if (sheet === "people") {
      setPeople((current) => current.filter((person) => person.original !== row.id));
      setRelationships((current) => current.filter((item) => item.personAOriginal !== row.id && item.personBOriginal !== row.id));
    }
    else if (sheet === "relationships") setRelationships((current) => current.filter((item) => item.id !== row.id));
    else setGlossary((current) => current.filter((term) => term.original !== row.id));
    setNotice("Đã xóa dòng.");
  }

  function editCell(value: string, index: number) {
    if (sheet === "glossary" && index === 2) {
      return <select aria-label={columns[index]} value={value} onChange={(event) => updateField(index, event.target.value)}>
        {Object.entries(STORY_TERM_KINDS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>;
    }
    if (sheet === "relationships" && index < 2) {
      return <select aria-label={columns[index]} value={value} onChange={(event) => updateField(index, event.target.value)}>
        <option value="">Chọn nhân vật</option>
        {value && !people.some((person) => person.original === value) && <option value={value}>{value}</option>}
        {people.map((person) => <option key={person.original} value={person.original}>{person.mapped} · {person.original}</option>)}
      </select>;
    }
    const disabled = sheet === "relationships" && (index === 4 || index === 5) &&
      !resolveCharacter(people, draft?.cells[index - 4] || "");
    return <input aria-label={columns[index]} value={value} disabled={disabled} placeholder={PLACEHOLDERS[sheet][index]}
      autoFocus={index === 0 && !draft?.id}
      onChange={(event) => updateField(index, event.target.value)} />;
  }

  function renderDraft() {
    if (!draft) return null;
    return <tr className="sheet-editing" onKeyDown={(event) => {
      if (event.key === "Enter" && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement) saveDraft();
      if (event.key === "Escape") {
        event.stopPropagation();
        setDraft(null);
        setNotice("");
      }
    }}>
      {draft.cells.map((value, index) => <td key={columns[index]}>{editCell(value, index)}</td>)}
      <td><div className="sheet-actions">
        <button type="button" className="sheet-primary" onClick={saveDraft}>Lưu dòng</button>
        <button type="button" onClick={() => { setDraft(null); setNotice(""); }}>Hủy</button>
      </div></td>
    </tr>;
  }

  return (
    <section className="story-sheet" aria-label="Bảng bộ nhớ truyện">
      <div className="sheet-topbar">
        <label>Hồ sơ truyện
          <select value={activeStoryId} onChange={(event) => setActiveStoryId(event.target.value)}>
            {stories.map((story) => <option key={story.id} value={story.id}>{story.name}</option>)}
          </select>
        </label>
        <label className="sheet-autosave"><input type="checkbox" checked={autoSave} onChange={(event) => setAutoSave(event.target.checked)} /> Tự lưu mục AI phát hiện</label>
        {!autoSave && detectedCount > 0 && <button type="button" onClick={onApplyDetected}>Lưu {detectedCount} mục đã phát hiện</button>}
      </div>
      <div className="sheet-tabs" aria-label="Trang tính">
        {(Object.keys(SHEETS) as Sheet[]).map((key) => <button type="button" key={key}
          aria-pressed={key === sheet} onClick={() => selectSheet(key)}>
          {SHEETS[key].label} <span>{key === "people" ? people.length : key === "relationships" ? relationships.length : glossary.length}</span>
        </button>)}
      </div>
      <div className="sheet-tools">
        <label><Search size={15} /><input type="search" aria-label="Tìm trong bảng" placeholder="Tìm tên, từ gốc hoặc ghi chú…"
          ref={sheet === "people" ? originalInputRef : undefined} value={query}
          onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label>
        <button type="button" className="sheet-primary" disabled={Boolean(draft)} onClick={() => startDraft()}><Plus size={15} /> Thêm dòng</button>
      </div>
      <div className="sheet-scroll" tabIndex={0} aria-label="Bảng có thể cuộn ngang">
        <table className={`sheet-grid sheet-${sheet}`}>
          <thead>
            <tr className="sheet-group"><th colSpan={columns.length + 1}>{SHEETS[sheet].label}</th></tr>
            <tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}<th scope="col">Thao tác</th></tr>
          </thead>
          <tbody>
            {draft?.id === null && renderDraft()}
            {filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map((row) =>
              draft?.id === row.id ? <Fragment key={row.id}>{renderDraft()}</Fragment> : (
                <tr key={row.id}>
                  {(row.display || row.cells).map((cell, index) => <td key={columns[index]}>{cell || <span className="sheet-empty-cell">—</span>}</td>)}
                  <td><div className="sheet-actions">
                    <button type="button" disabled={Boolean(draft)} aria-label={`Sửa ${sheet === "relationships" ? row.display?.slice(0, 2).join(" ↔ ") : row.cells[1]}`} onClick={() => startDraft(row)}><Pencil size={14} /></button>
                    <button type="button" disabled={Boolean(draft)} aria-label={`Xóa ${sheet === "relationships" ? row.display?.slice(0, 2).join(" ↔ ") : row.cells[1]}`} onClick={() => removeRow(row)}><Trash2 size={14} /></button>
                  </div></td>
                </tr>
              ))}
            {!filtered.length && !draft && <tr><td colSpan={columns.length + 1} className="sheet-empty">
              {query ? "Không tìm thấy dòng phù hợp." : "Chưa có mục nào. Thêm dòng hoặc dịch để AI điền các mục phát hiện được."}
            </td></tr>}
          </tbody>
        </table>
      </div>
      <div className="sheet-footer">
        <span role="status">{notice}</span>
        {pages > 1 && <div className="sheet-actions">
          <button type="button" aria-label="Trang trước" disabled={currentPage === 0 || Boolean(draft)} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} /></button>
          <span>{currentPage + 1} / {pages}</span>
          <button type="button" aria-label="Trang sau" disabled={currentPage + 1 === pages || Boolean(draft)} onClick={() => setPage(currentPage + 1)}><ChevronRight size={16} /></button>
        </div>}
      </div>
    </section>
  );
}
