import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  ArrowRight, BookOpen, Check, ChevronDown, ClipboardPaste, Copy, Languages,
  LoaderCircle, RotateCcw, Settings2, Square, Trash2, Upload, Users
} from "lucide-react";
import { STORY_NARRATION_PRESETS, TTS_EMOTION_TAGS, ZH_VI_NATURAL_TRANSLATION_GUIDE } from "../../data";
import { allowsTrends } from "../../translationTone";
import { readSubtitle, SUBTITLE_TIMELINE, subtitleReadability, VIETNAMESE_READING_SPEED } from "../../subtitles";
import type { ContentSafetyMode, EmotionalIntensity, StyleType, TranslateResponse, TrendIntensity } from "../../types";
import type { CharacterMemoryProps } from "../CharacterManager/CharacterMemory";
import type { MemorySheet } from "../CharacterManager/StoryMemorySheet";
import { StoryProfilesDialog, type StorySaveStatus } from "../CharacterManager/StoryProfilesDialog";

const CharacterMemory = lazy(() => import("../CharacterManager/CharacterMemory").then(({ CharacterMemory }) => ({
  default: CharacterMemory
})));

const examples = ZH_VI_NATURAL_TRANSLATION_GUIDE.practiceList;
const sample = examples[0].source + "\n他笑着问我：\"好久不见，你最近怎么样？\"";

interface TranslationPanelProps extends Omit<CharacterMemoryProps, "sheet" | "onSheetChange" | "onManageProfiles"> {
  activeTab: "translate" | "memory";
  setActiveTab: (tab: "translate" | "memory") => void;
  ready: boolean;
  storySaveStatus: StorySaveStatus;
  onRetryStorySave: () => void;
  sourceText: string;
  setSourceText: (text: string) => void;
  translationStyle: StyleType;
  setTranslationStyle: (style: StyleType) => void;
  translatedText: string;
  setTranslatedText: (text: string) => void;
  translationExplanation: string;
  setTranslationExplanation: (explanation: string) => void;
  storyInsight: string;
  setStoryInsight: (insight: string) => void;
  translateLoading: boolean;
  translateError: string;
  setTranslateError: (error: string) => void;
  isQuotaExhausted: boolean;
  retryCountdown: number;
  onTranslate: () => void;
  onStopTranslate: () => void;
  onImmediateRetry: () => void;
  includeInsights: boolean;
  setIncludeInsights: (include: boolean) => void;
  reviewTranslation: boolean;
  setReviewTranslation: (enabled: boolean) => void;
  reviewStatus?: TranslateResponse["reviewStatus"];
  reviewChanges: NonNullable<TranslateResponse["reviewChanges"]>;
  humanMode: boolean;
  setHumanMode: (mode: boolean) => void;
  trendIntensity: TrendIntensity;
  setTrendIntensity: (intensity: TrendIntensity) => void;
  emotionalIntensity: EmotionalIntensity;
  setEmotionalIntensity: (intensity: EmotionalIntensity) => void;
  contentSafetyMode: ContentSafetyMode;
  setContentSafetyMode: (mode: ContentSafetyMode) => void;
  enableTtsEmotionTags: boolean;
  setEnableTtsEmotionTags: (enabled: boolean) => void;
  enableStoryNarration: boolean;
  setEnableStoryNarration: (enabled: boolean) => void;
  sourceTextareaRef: RefObject<HTMLTextAreaElement | null>;
}

export function TranslationPanel({
  activeTab, setActiveTab, ready, storySaveStatus, onRetryStorySave, sourceText, setSourceText, translationStyle, setTranslationStyle,
  translatedText, setTranslatedText, translationExplanation, setTranslationExplanation, storyInsight, setStoryInsight,
  translateLoading, translateError, setTranslateError, isQuotaExhausted, retryCountdown,
  onTranslate, onStopTranslate, onImmediateRetry, includeInsights, setIncludeInsights,
  reviewTranslation, setReviewTranslation, reviewStatus, reviewChanges,
  humanMode, setHumanMode, trendIntensity, setTrendIntensity, emotionalIntensity, setEmotionalIntensity,
  contentSafetyMode, setContentSafetyMode, enableTtsEmotionTags, setEnableTtsEmotionTags, enableStoryNarration,
  setEnableStoryNarration, sourceTextareaRef, ...memory
}: TranslationPanelProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [memorySheet, setMemorySheet] = useState<MemorySheet>("people");
  const [profilesOpen, setProfilesOpen] = useState(false);
  const openProfiles = useCallback(() => setProfilesOpen(true), []);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [clipboardStatus, setClipboardStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const clipboardTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  const sourceHasText = Boolean(sourceText.trim());
  const detectedCount = memory.detectedCharacters.length + (memory.detectedHonorifics?.length || 0) +
    (memory.detectedRelationships?.length || 0) + memory.detectedTerms.length;
  const hasAnalysis = Boolean(translationExplanation || storyInsight);
  const qualityNotice = translatedText && reviewStatus === "incomplete"
    ? "Chưa đối chiếu được hết với bản gốc. Kết quả còn phần bản nháp."
    : "";
  const readingSpeed = useMemo(() => SUBTITLE_TIMELINE.test(translatedText)
    ? subtitleReadability(readSubtitle(translatedText).cues)
    : undefined, [translatedText]);

  useEffect(() => () => clearTimeout(clipboardTimer.current), []);

  function updateSource(text: string) {
    setSourceText(text);
    setClipboardStatus("");
  }

  async function pasteSource() {
    try {
      updateSource(await navigator.clipboard.readText());
      sourceTextareaRef.current?.focus();
    } catch {
      setClipboardStatus("Không đọc được bảng nhớ tạm. Hãy dán trực tiếp vào ô nhập.");
      sourceTextareaRef.current?.focus();
    }
  }

  async function readSource(file: File | undefined) {
    if (!file) return;
    try {
      updateSource(await file.text());
      sourceTextareaRef.current?.focus();
    } catch {
      setClipboardStatus("Không đọc được tệp đã chọn.");
    }
  }

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(translatedText);
      setClipboardStatus("");
      setCopied(true);
      clearTimeout(clipboardTimer.current);
      clipboardTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      setClipboardStatus("Không thể sao chép tự động. Bạn có thể chọn và sao chép bản dịch.");
    }
  }

  function insertSnippet(snippet: string) {
    const input = sourceTextareaRef.current;
    if (!input) return;
    const start = input.selectionStart;
    updateSource(sourceText.slice(0, start) + snippet + sourceText.slice(input.selectionEnd));
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  }

  return (
    <div className="studio">
      <nav className="studio-nav" aria-label="Khu vực làm việc">
        <button type="button" aria-pressed={activeTab === "translate"} onClick={() => setActiveTab("translate")}>
          <Languages size={17} /> Bản dịch
        </button>
        <button type="button" aria-pressed={activeTab === "memory"} disabled={!ready || translateLoading}
          onClick={() => setActiveTab("memory")}>
          <Users size={17} /> Bộ nhớ truyện
          {detectedCount > 0 && <span className="detection-count">{detectedCount}</span>}
        </button>
      </nav>

      {profilesOpen ? (
        <StoryProfilesDialog stories={memory.stories} setStories={memory.setStories} activeStoryId={memory.activeStoryId}
          onSelect={memory.setActiveStoryId} saveStatus={storySaveStatus} onRetrySave={onRetryStorySave}
          onDismiss={() => setProfilesOpen(false)} />
      ) : storySaveStatus === "error" && (
        <div className="profile-storage-error">
          <span role="alert">Trình duyệt chưa lưu được hồ sơ.</span>
          <button type="button" className="sheet-button" onClick={onRetryStorySave}>Thử lưu lại</button>
        </div>
      )}

      {activeTab === "memory" ? (
        <div className="memory-workspace">
          <Suspense fallback={<p className="p-5 text-sm" role="status">Đang tải bộ nhớ truyện…</p>}>
            {ready && <CharacterMemory key={memory.activeStoryId} {...memory} sheet={memorySheet} onSheetChange={setMemorySheet}
              onManageProfiles={openProfiles} />}
          </Suspense>
        </div>
      ) : (
        <>
          <section className="translation-board" aria-label="Soạn bản dịch">
            <div className="editor-grid">
              <div className="editor-pane">
                <div className="editor-heading">
                  <label htmlFor="source-text"><span className="language-mark" aria-hidden="true">中</span>Tiếng Trung</label>
                  <div className="editor-actions">
                    <button type="button" className="quiet-button" disabled={translateLoading} onClick={pasteSource} title="Dán từ bảng nhớ tạm">
                      <ClipboardPaste size={16} /> <span>Dán</span>
                    </button>
                    <button type="button" className="quiet-button" disabled={translateLoading} onClick={() => fileInput.current?.click()} title="Mở tệp TXT, SRT hoặc VTT">
                      <Upload size={16} /> <span>Mở tệp</span>
                    </button>
                    <input type="file" ref={fileInput} hidden accept=".txt,.srt,.vtt,text/plain,text/vtt"
                      onChange={(event) => {
                        void readSource(event.currentTarget.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                    />
                  </div>
                </div>

                <textarea id="source-text" ref={sourceTextareaRef} className="editor-text source-text" lang="zh"
                  spellCheck={false} value={sourceText} readOnly={translateLoading}
                  placeholder="Nhập hoặc dán văn bản tiếng Trung…"
                  onChange={(event) => updateSource(event.target.value)}
                />

                <div className="editor-footer">
                  <span>{sourceText.length.toLocaleString("vi-VN")} ký tự</span>
                  {sourceText ? (
                    <button type="button" className="quiet-button" disabled={translateLoading} onClick={() => updateSource("")}>
                      <Trash2 size={15} /> Xóa nguồn
                    </button>
                  ) : (
                    <button type="button" className="quiet-button" onClick={() => {
                      updateSource(sample);
                      sourceTextareaRef.current?.focus();
                    }}>Dùng đoạn mẫu <ArrowRight size={14} /></button>
                  )}
                </div>
              </div>

              <div className="editor-pane result-pane">
                <div className="editor-heading">
                  <h2 id="result-heading"><span className="language-mark result-mark" aria-hidden="true">Vi</span>Tiếng Việt</h2>
                  <div className="editor-actions">
                    <button type="button" className="quiet-button" disabled={!translatedText} onClick={copyResult}>
                      {copied ? <Check size={16} /> : <Copy size={16} />} <span>{copied && translatedText ? "Đã chép" : "Sao chép"}</span>
                    </button>
                  </div>
                </div>
                {translatedText ? (
                  <textarea className="editor-text result-text" aria-labelledby="result-heading" lang="vi" readOnly value={translatedText} />
                ) : (
                  <div className="editor-text result-empty" role="status">
                    <div>
                      {translateLoading && <LoaderCircle className="animate-spin" size={19} />}
                      {isQuotaExhausted ? `Đang chờ thử lại sau ${retryCountdown}s` :
                        translateLoading ? "Đang dịch sang tiếng Việt…" : "Bản dịch sẽ xuất hiện ở đây"}
                    </div>
                  </div>
                )}
                <div className="editor-footer">
                  <span>{translatedText ? `${translatedText.length.toLocaleString("vi-VN")} ký tự` : ""}</span>
                  {translatedText && (
                    <button type="button" className="quiet-button" onClick={() => {
                      setTranslatedText("");
                      setTranslationExplanation("");
                      setStoryInsight("");
                      setTranslateError("");
                    }}><Trash2 size={15} /> Xóa bản dịch</button>
                  )}
                </div>
              </div>
            </div>

            <div className="translation-toolbar">
              <div className="translation-options">
                <label>
                  <span>Văn phong</span>
                  <select value={translationStyle} disabled={translateLoading}
                    onChange={(event) => setTranslationStyle(event.target.value as StyleType)}>
                    <option value="daily">Tự nhiên</option>
                    <option value="professional">Trang trọng</option>
                    <option value="office">Công sở</option>
                    <option value="genz">Tự nhiên + slang Việt</option>
                  </select>
                </label>
                {allowsTrends(translationStyle) && (
                  <label>
                    <span>Độ bắt trend</span>
                    <select value={trendIntensity} disabled={translateLoading}
                      onChange={(event) => setTrendIntensity(event.target.value as TrendIntensity)}>
                      <option value="off">Tắt</option>
                      <option value="light">Nhẹ</option>
                      <option value="balanced">Vừa</option>
                      <option value="bold">Đậm</option>
                    </select>
                  </label>
                )}
                <label>
                  <span>Hồ sơ truyện</span>
                  <select value={memory.activeStoryId} disabled={!ready || translateLoading}
                    onChange={(event) => memory.setActiveStoryId(event.target.value)}>
                    {memory.stories.map((story) => <option key={story.id} value={story.id}>{story.name}</option>)}
                  </select>
                </label>
              </div>
              <div className="translate-action">
                {translateLoading ? (
                  <button type="button" className="primary-button stop-button" onClick={onStopTranslate}>
                    <Square size={16} /> Dừng dịch
                  </button>
                ) : (
                  <button type="button" className="primary-button" disabled={!ready || !sourceHasText} onClick={onTranslate}>
                    Dịch sang tiếng Việt <ArrowRight size={18} />
                  </button>
                )}
                {isQuotaExhausted ? (
                  <button type="button" className="quiet-button" onClick={onImmediateRetry}><RotateCcw size={14} /> Thử lại ngay</button>
                ) : <kbd>{translateLoading ? "Esc" : "Ctrl + Enter"}</kbd>}
              </div>
            </div>
            {(translateError || clipboardStatus || qualityNotice) && (
              <div className="editor-message" role={translateError ? "alert" : "status"}>
                {translateError || clipboardStatus || qualityNotice}
                {translateError && sourceHasText && !translateLoading && (
                  <button type="button" className="quiet-button" onClick={onImmediateRetry}><RotateCcw size={14} /> Thử lại</button>
                )}
              </div>
            )}
          </section>

          <div className="studio-details">
            <details onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}>
              <summary><Settings2 size={17} /><span>Tùy chọn dịch</span><ChevronDown size={16} /></summary>
              {advancedOpen && (
                <fieldset className="detail-content option-grid" disabled={translateLoading}>
                  <label><input type="checkbox" checked={includeInsights} onChange={(event) => setIncludeInsights(event.target.checked)} /> Thêm giải thích và bài học</label>
                  <label><input type="checkbox" checked={reviewTranslation} onChange={(event) => setReviewTranslation(event.target.checked)} /> Soát nghĩa và biên tập câu</label>
                  <label><input type="checkbox" checked={enableTtsEmotionTags} onChange={(event) => setEnableTtsEmotionTags(event.target.checked)} /> Thẻ cảm xúc cho giọng đọc</label>
                  <label><input type="checkbox" checked={enableStoryNarration} onChange={(event) => setEnableStoryNarration(event.target.checked)} /> Thêm lời mở và kết truyện</label>
                  <label><input type="checkbox" checked={humanMode} onChange={(event) => setHumanMode(event.target.checked)} /> Tăng khẩu ngữ khi dịch Gen Z</label>
                  <label>Mức độ cảm xúc
                    <select value={emotionalIntensity} onChange={(event) => setEmotionalIntensity(event.target.value as EmotionalIntensity)}>
                      <option value="neutral">Tiết chế</option><option value="moderate">Vừa phải</option><option value="intense">Mạnh</option><option value="dramatic">Kịch tính</option>
                    </select>
                  </label>
                  <label>Cách diễn đạt
                    <select value={contentSafetyMode} onChange={(event) => setContentSafetyMode(event.target.value as ContentSafetyMode)}>
                      <option value="faithful">Sát nguyên tác</option><option value="advertiser_safe">Nói giảm cho quảng cáo</option>
                    </select>
                  </label>
                </fieldset>
              )}
            </details>

            <details onToggle={(event) => setToolsOpen(event.currentTarget.open)}>
              <summary><BookOpen size={17} /><span>Mẫu và công cụ biên tập</span><ChevronDown size={16} /></summary>
              {toolsOpen && (
                <fieldset className="detail-content editor-tools" disabled={translateLoading}>
                  <div>
                    <h3>Đoạn mẫu Trung–Việt</h3>
                    <ul>{examples.map((example) => (
                      <li key={example.source}>
                        <div><p lang="zh">{example.source}</p><p>{example.expected}</p></div>
                        <button className="quiet-button" type="button" onClick={() => {
                          updateSource(example.source);
                          sourceTextareaRef.current?.focus();
                        }}>Dùng mẫu <ArrowRight size={14} /></button>
                      </li>
                    ))}</ul>
                  </div>
                  <div>
                    <h3>Chèn vào văn bản</h3>
                    <div className="snippet-list">
                      {TTS_EMOTION_TAGS.map(({ tag, label }) => (
                        <button className="quiet-button" type="button" key={tag} onClick={() => insertSnippet(tag + " ")}>{label}</button>
                      ))}
                    </div>
                    <div className="snippet-list">
                      {STORY_NARRATION_PRESETS.map(({ label, text }) => (
                        <button className="quiet-button" type="button" key={label} onClick={() => insertSnippet(text)}>{label}</button>
                      ))}
                    </div>
                  </div>
                </fieldset>
              )}
            </details>

            {hasAnalysis && (
              <details>
                <summary><BookOpen size={17} /><span>Ghi chú bản dịch và bài học</span><ChevronDown size={16} /></summary>
                <div className="detail-content translation-notes">
                  {translationExplanation && <p>{translationExplanation}</p>}
                  {storyInsight && <p>{storyInsight}</p>}
                </div>
              </details>
            )}

            {readingSpeed && readingSpeed.count > 0 && (
              <details className="review-details">
                <summary><BookOpen size={17} /><span>{readingSpeed.count} mục phụ đề có thể khó đọc kịp</span><ChevronDown size={16} /></summary>
                <div className="detail-content translation-notes">
                  <p>Ngưỡng tham khảo {VIETNAMESE_READING_SPEED} ký tự/giây.</p>
                  <ul>
                    {readingSpeed.examples.map(({ label, start, charactersPerSecond }, index) => (
                      <li key={index}>Mục {label} · {start} · {charactersPerSecond.toLocaleString("vi-VN")} ký tự/giây</li>
                    ))}
                  </ul>
                  {readingSpeed.count > readingSpeed.examples.length && (
                    <p>Và {readingSpeed.count - readingSpeed.examples.length} mục khác.</p>
                  )}
                </div>
              </details>
            )}

            {!!translatedText && !!reviewChanges.length && (
              <details className="review-details">
                <summary><BookOpen size={17} /><span>Đối chiếu những chỗ đã sửa</span><ChevronDown size={16} /></summary>
                <ol className="detail-content review-examples">
                  {reviewChanges.map((change, index) => (
                    <li key={index}>
                      <p lang="zh">{change.source}</p>
                      <dl>
                        <div><dt>Bản nháp</dt><dd>{change.before}</dd></div>
                        <div><dt>Bản đã sửa</dt><dd>{change.after}</dd></div>
                      </dl>
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </div>
        </>
      )}
    </div>
  );
}
