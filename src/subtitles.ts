const TIMESTAMP = "(?:\\d{1,3}:)?\\d{2}:\\d{2}(?:[.,]\\d{1,3})?";
export const SUBTITLE_TIMELINE = new RegExp(`^[ \\t\\uFEFF]*(${TIMESTAMP})[ \\t]*-->[ \\t]*(${TIMESTAMP})(?=[ \\t\\r\\n]|$)`, "m");

interface SubtitleLine {
  index: number;
  text: string;
  cue: number;
  durationMs: number;
}

interface SubtitleCue {
  label: string;
  start: string;
  timeline: string;
  startMs: number;
  endMs: number;
  lines: SubtitleLine[];
}

interface SubtitleChunk {
  groups: SubtitleLine[][];
  lineCount: number;
}

function timeInMilliseconds(timestamp: string): number {
  const [time, fraction = ""] = timestamp.split(/[.,]/u);
  return time.split(":").reduce((seconds, part) => seconds * 60 + Number(part), 0) * 1000
    + Number(fraction.padEnd(3, "0"));
}

export function readSubtitle(text: string) {
  const parts = text.split(/(\r\n|\n|\r)/);
  const cues: SubtitleCue[] = [];
  let cue: SubtitleCue | undefined;
  let inMetadata = false;

  for (let index = 0; index < parts.length; index += 2) {
    const line = parts[index];
    const trimmed = line.trim();
    if (!trimmed) {
      cue = undefined;
      inMetadata = false;
      continue;
    }
    if (!cue && /^(?:NOTE(?:\s|$)|STYLE$|REGION$)/u.test(trimmed)) inMetadata = true;
    if (inMetadata) continue;

    const timeline = SUBTITLE_TIMELINE.exec(line);
    if (timeline) {
      const previous = parts[index - 2]?.trim() || "";
      cue = {
        label: /^\d+$/u.test(previous) ? previous : String(cues.length + 1),
        start: timeline[1],
        timeline: line,
        startMs: timeInMilliseconds(timeline[1]),
        endMs: timeInMilliseconds(timeline[2]),
        lines: []
      };
      cues.push(cue);
    } else if (cue) {
      // Accept SRT files with a numbered cue immediately after the previous text.
      if (/^\d+$/u.test(trimmed) && SUBTITLE_TIMELINE.test(parts[index + 2] || "")) continue;
      cue.lines.push({ index, text: line, cue: cues.length, durationMs: cue.endMs - cue.startMs });
    }
  }

  return { parts, cues };
}

const FORMAT_MARKER = /<\/?[a-z][^>\r\n]*>|\{\\[^}\r\n]+\}|♪/giu;
const NEW_SPEAKER = /^\s*(?:[-–—]|>>|<v(?:[.\s>])|[\p{L}]{1,8}[：:])/iu;
const SPEAKER_PREFIX = /^\s*([-–—]|>>)/u;
const SENTENCE_END = /[。！？.!?][”’」』）)】》"']*$/u;

function subtitleMarkers(text: string): string[] {
  return text.match(FORMAT_MARKER) || [];
}

export function subtitleDialogue(text: string): string {
  return text.replace(FORMAT_MARKER, "");
}

export function preservesSubtitleLine(source: string, translation: string): boolean {
  const prefix = SPEAKER_PREFIX.exec(source)?.[1];
  return (!prefix || SPEAKER_PREFIX.exec(translation)?.[1] === prefix) && !SUBTITLE_TIMELINE.test(translation) &&
    JSON.stringify(subtitleMarkers(source)) === JSON.stringify(subtitleMarkers(translation));
}

function canContinueSentence(previous: SubtitleCue, next: SubtitleCue): boolean {
  const gap = next.startMs - previous.endMs;
  if (gap < 0 || gap > 1000) return false;
  if (next.lines.some(({ text }) => NEW_SPEAKER.test(text)) ||
      previous.lines.slice(1).some(({ text }) => NEW_SPEAKER.test(text))) return false;
  const previousText = subtitleDialogue(previous.lines.at(-1)?.text || "").trim();
  return Boolean(previousText) && !SENTENCE_END.test(previousText);
}

export function planSubtitleChunks(cues: SubtitleCue[], maxLines = 70): SubtitleChunk[] {
  if (!Number.isInteger(maxLines) || maxLines < 1) throw new RangeError("maxLines must be a positive integer");
  const chunks: SubtitleChunk[] = [];
  let group: SubtitleLine[] = [];
  let previous: SubtitleCue | undefined;

  function appendGroup(lines: SubtitleLine[]) {
    if (!lines.length) return;
    let chunk = chunks.at(-1);
    if (!chunk || chunk.lineCount + lines.length > maxLines) {
      chunk = { groups: [], lineCount: 0 };
      chunks.push(chunk);
    }
    chunk.groups.push(lines);
    chunk.lineCount += lines.length;
  }

  for (const cue of cues) {
    const fits = cue.lines.length > 0 && group.length + cue.lines.length <= maxLines;
    if (!previous || !fits || !canContinueSentence(previous, cue)) {
      appendGroup(group);
      group = [];
    }
    // A malformed cue can have more lines than an entire request.
    let offset = 0;
    while (cue.lines.length - offset > maxLines) {
      appendGroup(cue.lines.slice(offset, offset + maxLines));
      offset += maxLines;
    }
    group.push(...cue.lines.slice(offset));
    previous = cue.lines.length ? cue : undefined;
  }
  appendGroup(group);
  return chunks;
}

export function subtitleChunkInput(chunk: SubtitleChunk, sourceLang: string) {
  const lines = chunk.groups.flat();
  let offset = 0;
  const continuations: { ids: number[]; source: string }[] = [];
  const source = chunk.groups.map((group) => {
    const start = offset;
    offset += group.length;
    if (group.length === 1) return group[0].text;
    if (group.slice(1).some(({ text }) => NEW_SPEAKER.test(text))) {
      return group.map(({ text }) => text).join("\n");
    }
    const text = group.map((line) => subtitleDialogue(line.text).trim());
    const joined = sourceLang === "zh" ? text.reduce((previous, current) => {
      const separateWords = /[\p{Script=Latin}\d]$/u.test(previous) && /^[\p{Script=Latin}\d]/u.test(current);
      return previous + (separateWords ? " " : "") + current;
    }, "") : text.join(" ");
    continuations.push({ ids: group.map((_, index) => start + index), source: joined });
    return joined;
  }).join("\n");

  return {
    lines,
    source,
    prompt: {
      lines: lines.map(({ text, cue, durationMs }, id) => ({ id, cue, durationMs, text })),
      continuations
    }
  };
}

export function subtitleRequests(text: string) {
  if (!SUBTITLE_TIMELINE.test(text)) return;
  const { parts, cues } = readSubtitle(text);
  const chunks = planSubtitleChunks(cues);
  if (chunks.length < 2) return;

  const batches = chunks.map((chunk) => {
    const lines = chunk.groups.flat();
    const segments: string[][] = [];
    let previousCue = -1;
    for (const line of lines) {
      if (line.cue !== previousCue) {
        segments.push([String(segments.length + 1), cues[line.cue - 1].timeline]);
        previousCue = line.cue;
      }
      segments.at(-1)!.push(line.text);
    }
    return { lines, text: segments.map((segment) => segment.join("\n")).join("\n\n") };
  });
  return { parts, batches };
}

export const VIETNAMESE_READING_SPEED = 17;

export function subtitleReadability(cues: SubtitleCue[]) {
  const examples: { label: string; start: string; charactersPerSecond: number }[] = [];
  let count = 0;
  for (const cue of cues) {
    const duration = (cue.endMs - cue.startMs) / 1000;
    if (duration <= 0) continue;
    const visible = cue.lines.map(({ text }) => subtitleDialogue(text).trim()).filter(Boolean).join(" ");
    const charactersPerSecond = [...visible.normalize("NFC")].length / duration;
    if (charactersPerSecond <= VIETNAMESE_READING_SPEED) continue;
    count++;
    if (examples.length < 6) examples.push({
      label: cue.label,
      start: cue.start,
      charactersPerSecond: Math.round(charactersPerSecond * 10) / 10
    });
  }
  return { count, examples };
}

export function sameSubtitleStructure(source: string, translation: string): boolean {
  const layout = (text: string) => {
    const { parts, cues } = readSubtitle(text);
    for (const cue of cues) for (const { index } of cue.lines) parts[index] = "";
    return { template: parts.join(""), lineCounts: cues.map(({ lines }) => lines.length).join(",") };
  };
  const before = layout(source);
  const after = layout(translation);
  return Boolean(before.lineCounts) && before.template === after.template && before.lineCounts === after.lineCounts;
}
