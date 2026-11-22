import { useId, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Merge } from "lucide-react";
import { type CharacterName, memoryKey } from "../types";
import type { CharacterMerge } from "../translationMemory";

export interface CharacterMergeSuggestion {
  charA: CharacterName;
  charB: CharacterName;
  reason: string;
  matchScore: number;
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
  dismissed: ReadonlyMap<CharacterName, ReadonlySet<CharacterName>> = new Map()
): CharacterMergeSuggestion[] {
  const suggestions: CharacterMergeSuggestion[] = [];
  const len = characterNames.length;
  const indexed = characterNames.map((person) => ({
    original: memoryKey(person.original),
    mapped: memoryKey(person.mapped),
    stripped: stripPunctuationAndSpaces(person.original),
    aliases: new Set((person.aliases || []).map(memoryKey))
  }));

  for (let i = 0; i < len; i++) {
    for (let j = i + 1; j < len; j++) {
      const charA = characterNames[i];
      const charB = characterNames[j];

      if (!charA.original || !charB.original || dismissed.get(charA)?.has(charB) || dismissed.get(charB)?.has(charA)) continue;

      const a = indexed[i];
      const b = indexed[j];
      const normOrigA = a.original;
      const normOrigB = b.original;
      const normMappedA = a.mapped;
      const normMappedB = b.mapped;

      let matched = false;
      let reason = "";
      let matchScore = 0;

      if (normOrigA === normOrigB) {
        matched = true;
        reason = "Trùng tên gốc";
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
        suggestions.push({
          charA,
          charB,
          reason,
          matchScore,
        });
      }
    }
  }

  return suggestions.sort((a, b) => b.matchScore - a.matchScore);
}

function suggestedMerge(pair: CharacterMergeSuggestion): CharacterMerge {
  const lockedA = pair.charA.mappedManuallyEdited || pair.charA.source === "manual";
  const lockedB = pair.charB.mappedManuallyEdited || pair.charB.source === "manual";
  return lockedB && !lockedA ? { keep: pair.charB, remove: pair.charA } : { keep: pair.charA, remove: pair.charB };
}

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
      if (memoryKey(match.charA.original) !== memoryKey(match.charB.original) ||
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
          {pair && <p>Chỉ gộp khi hai dòng là cùng một nhân vật.</p>}
        </div>
        {exactPairs.length > 1 && (
          <button type="button" className="sheet-button" onClick={() => merge(exactPairs)}>
            Gộp {exactPairs.length} cặp trùng tên gốc
          </button>
        )}
      </div>
      {pair && keep ? (
        <div className="sheet-merge-review">
          <p className="sheet-merge-reason">{pair.reason}</p>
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
