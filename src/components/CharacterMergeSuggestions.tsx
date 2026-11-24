import { useId, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Merge } from "lucide-react";
import { type CharacterName } from "../types";
import type { CharacterMerge } from "../translationMemory";
import {
  detectMergeSuggestions,
  isSafeExactDuplicatePair,
  suggestedMerge,
  type CharacterMergeSuggestion,
  type DuplicateCategory
} from "../characterDuplicateDetection";

export { detectMergeSuggestions, type CharacterMergeSuggestion };

const CATEGORY_LABELS: Record<DuplicateCategory, string> = {
  exact: "Trùng tên gốc",
  alias: "Trùng biệt danh",
  mapped: "Trùng / gần tên dịch",
  nickname: "Biệt danh / gọi tắt",
  title: "Kèm chức danh",
  similar: "Tên gần giống"
};

export function CharacterMergeSuggestions({
  characterNames,
  onMerge
}: {
  characterNames: CharacterName[];
  onMerge: (merges: CharacterMerge[]) => number;
}) {
  const choiceName = useId();
  const [dismissed, setDismissed] = useState<Map<CharacterName, Set<CharacterName>>>(() => new Map());
  const [pairIndex, setPairIndex] = useState(0);
  const [choice, setChoice] = useState<{ pair: CharacterMergeSuggestion; keep: CharacterName }>();
  const [error, setError] = useState("");
  const suggestions = useMemo(() => detectMergeSuggestions(characterNames, dismissed), [characterNames, dismissed]);

  const currentIndex = Math.max(0, Math.min(pairIndex, suggestions.length - 1));
  const pair = suggestions[currentIndex];
  const keep = choice && choice.pair === pair ? choice.keep : pair && suggestedMerge(pair).keep;
  const exactPairs = useMemo(() => {
    const pairs: CharacterMerge[] = [];
    const used = new Set<CharacterName>();
    for (const match of suggestions) {
      if (!isSafeExactDuplicatePair(match) ||
          used.has(match.charA) || used.has(match.charB)) continue;
      used.add(match.charA);
      used.add(match.charB);
      pairs.push(suggestedMerge(match));
    }
    return pairs;
  }, [suggestions]);

  function merge(merges: CharacterMerge[]) {
    const count = onMerge(merges);
    setPairIndex(currentIndex);
    setError(count ? "" : "Danh sách đã thay đổi. Hãy kiểm tra lại cặp tên.");
  }

  return (
    <div className="sheet-merge">
      <div className="sheet-merge-header">
        <div>
          <h3>Tên trùng hoặc tương tự</h3>
          {pair && <p>Phát hiện {suggestions.length} cặp nghi trùng. Chỉ gộp khi hai dòng là cùng một nhân vật.</p>}
        </div>
        {exactPairs.length > 1 && (
          <button type="button" className="sheet-button" onClick={() => merge(exactPairs)}>
            Gộp {exactPairs.length} cặp trùng tên gốc
          </button>
        )}
      </div>
      {pair && keep ? (
        <div className="sheet-merge-review">
          <p className="sheet-merge-reason">
            <strong>{CATEGORY_LABELS[pair.category]}</strong> · {pair.reason}
          </p>
          <fieldset className="sheet-merge-pair">
            <legend>Chọn dòng giữ lại</legend>
            {[pair.charA, pair.charB].map((person, index) => (
              <label key={index} className="sheet-merge-person" data-selected={person === keep}>
                <span className="sheet-merge-name">
                  <input type="radio" name={choiceName} checked={person === keep}
                    onChange={() => setChoice({ pair, keep: person })} />
                  <span><strong>{person.mapped}</strong> <span lang="zh">{person.original}</span></span>
                </span>
                {(person.role || person.thirdPerson) && (
                  <span className="text-memory-muted">{[person.role, person.thirdPerson].filter(Boolean).join(" · ")}</span>
                )}
                {person.aliases?.length ? <span className="text-memory-muted">Biệt danh: {person.aliases.join(", ")}</span> : null}
                {person.note && <span className="text-memory-muted">{person.note}</span>}
              </label>
            ))}
          </fieldset>
          <div className="sheet-merge-actions">
            <div className="sheet-actions" aria-label="Duyệt cặp tên">
              <button type="button" aria-label="Cặp trước" disabled={currentIndex === 0} onClick={() => setPairIndex(currentIndex - 1)}>
                <ChevronLeft size={16} />
              </button>
              <span>{currentIndex + 1} / {suggestions.length} cặp</span>
              <button type="button" aria-label="Cặp sau" disabled={currentIndex + 1 === suggestions.length} onClick={() => setPairIndex(currentIndex + 1)}>
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="sheet-actions">
              <button type="button" onClick={() => {
                setDismissed((current) => new Map(current).set(pair.charA, new Set([...(current.get(pair.charA) || []), pair.charB])));
                setPairIndex(currentIndex);
                setError("");
              }}>Bỏ qua</button>
              <button type="button" className="primary-button" onClick={() => merge([{ keep, remove: keep === pair.charA ? pair.charB : pair.charA }])}>
                <Merge size={15} /> Gộp cặp này
              </button>
            </div>
          </div>
        </div>
      ) : <p className="sheet-merge-empty" role="status">Không còn cặp nào cần kiểm tra.</p>}
      {error && <p role="alert" className="profile-storage-error">{error}</p>}
    </div>
  );
}
