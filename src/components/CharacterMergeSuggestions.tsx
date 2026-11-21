import { useMemo, useState } from "react";
import { CharacterName, memoryKey } from "../types";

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

      const pairId = JSON.stringify([i, j, normOrigA, normOrigB]);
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

export interface CharacterMerge {
  keep: CharacterName;
  remove: CharacterName;
  suggested?: Pick<CharacterName, "mapped" | "role">;
}

function suggestedMerge(pair: CharacterMergeSuggestion): CharacterMerge {
  return {
    keep: pair.charA,
    remove: pair.charB,
    suggested: { mapped: pair.suggestedMapped, role: pair.suggestedRole }
  };
}

export function CharacterMergeSuggestions({
  characterNames,
  onMerge
}: {
  characterNames: CharacterName[];
  onMerge: (merges: CharacterMerge[]) => void;
}) {
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const suggestions = useMemo(() => detectMergeSuggestions(characterNames, dismissed), [characterNames, dismissed]);

  const batch: CharacterMerge[] = [];
  const used = new Set<CharacterName>();
  for (const pair of suggestions) {
    if (used.has(pair.charA) || used.has(pair.charB)) continue;
    used.add(pair.charA);
    used.add(pair.charB);
    batch.push(suggestedMerge(pair));
  }

  return (
    <div className="sheet-merge">
      <div className="sheet-merge-header">
        <div>
          <h3>Gợi ý hợp nhất tên</h3>
          <p>Tên gốc của dòng được gộp sẽ trở thành biệt danh của nhân vật được giữ.</p>
        </div>
        {batch.length > 1 && (
          <button type="button" className="sheet-button" onClick={() => onMerge(batch)}>
            Hợp nhất {batch.length} cặp
          </button>
        )}
      </div>
      {suggestions.length === 0 ? (
        <p className="sheet-merge-empty" role="status">Chưa thấy tên tương đồng cần kiểm tra.</p>
      ) : (
        <ul className="sheet-merge-list">
          {suggestions.map((pair) => (
            <li key={pair.id}>
              <div className="sheet-merge-reason">
                <span>{pair.reason}</span>
                <strong>{pair.matchScore}%</strong>
              </div>
              <div className="sheet-merge-pair">
                {[pair.charA, pair.charB].map((person, index) => (
                  <div key={index} className="sheet-merge-person">
                    <p><strong>{person.mapped}</strong> <span>{person.original}</span></p>
                    {(person.role || person.thirdPerson) && (
                      <p className="text-memory-muted">{[person.role, person.thirdPerson].filter(Boolean).join(" · ")}</p>
                    )}
                    <button type="button" className="sheet-button"
                      aria-label={`Gộp và giữ ${person.mapped} (${person.original})`}
                      onClick={() => onMerge([{ keep: person, remove: index === 0 ? pair.charB : pair.charA }])}>
                      Gộp và giữ tên này
                    </button>
                  </div>
                ))}
              </div>
              <div className="sheet-merge-actions">
                <button type="button" className="quiet-button" onClick={() => onMerge([suggestedMerge(pair)])}>
                  Dùng đề xuất · {pair.suggestedMapped}
                </button>
                <button type="button" className="quiet-button"
                  onClick={() => setDismissed((current) => new Set([...current, pair.id]))}>
                  Bỏ qua cặp này
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
