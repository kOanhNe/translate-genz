import { useEffect, useId, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import type { Story } from "../../types";

export type StorySaveStatus = "saving" | "saved" | "error";

type ProfileAction =
  | { kind: "rename"; id: string; name: string }
  | { kind: "delete"; id: string };

interface Props {
  stories: Story[];
  setStories: Dispatch<SetStateAction<Story[]>>;
  activeStoryId: string;
  onSelect: (id: string) => void;
  saveStatus: StorySaveStatus;
  onRetrySave: () => void;
  onDismiss: () => void;
}

function createStory(name: string): Story {
  return {
    id: `story-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`,
    name,
    genre: "auto",
    pronoun: "auto",
    customPronoun: "",
    characters: [],
    autoUpdateMemory: true
  };
}

export function StoryProfilesDialog({
  stories, setStories, activeStoryId, onSelect, saveStatus, onRetrySave, onDismiss
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [action, setAction] = useState<ProfileAction | null>(null);
  const [newName, setNewName] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  function addStory() {
    const name = newName.trim();
    if (!name) return;
    const story = createStory(name);
    setStories((current) => [...current, story]);
    onSelect(story.id);
    setNewName("");
    setNotice(`Đã tạo “${name}”.`);
  }

  function renameStory(story: Story, value: string) {
    const name = value.trim();
    if (!name) return;
    if (name !== story.name) {
      setStories((current) => current.map((entry) => entry.id === story.id ? { ...entry, name } : entry));
      setNotice(`Đã đổi tên thành “${name}”.`);
    }
    setAction(null);
  }

  function deleteStory(story: Story, index: number) {
    const fallback = stories[index + 1] ?? stories[index - 1] ?? createStory("Truyện mới");
    setStories((current) => {
      const remaining = current.filter((entry) => entry.id !== story.id);
      return remaining.length ? remaining : [fallback];
    });
    if (story.id === activeStoryId) onSelect(fallback.id);
    setAction(null);
    setNotice(`Đã xóa “${story.name}”.`);
  }

  return (
    <dialog ref={dialogRef} className="profile-dialog" aria-labelledby={titleId} onKeyDown={(event) => {
      event.stopPropagation();
      if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
    }} onCancel={(event) => {
      event.preventDefault();
      if (action) setAction(null);
      else onDismiss();
    }}>
      <div className="profile-dialog-header">
        <h2 id={titleId}>Quản lý hồ sơ truyện</h2>
        <button type="button" className="quiet-button" aria-label="Đóng quản lý hồ sơ" onClick={onDismiss} autoFocus>
          <X size={18} />
        </button>
      </div>
      <div className="profile-form">
        <label>Tên truyện mới
          <input value={newName} onChange={(event) => setNewName(event.target.value)} disabled={Boolean(action)} onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) addStory();
          }} />
        </label>
        <button type="button" className="primary-button" disabled={Boolean(action) || !newName.trim()} onClick={addStory}>
          <Plus size={16} /> Tạo hồ sơ
        </button>
      </div>
      <ul className="profile-list" aria-label="Danh sách hồ sơ">
        {stories.map((story, index) => (
          <li key={story.id}>
            {action?.id === story.id && action.kind === "rename" ? (
              <div className="profile-form profile-inline">
                <label>Tên hồ sơ truyện
                  <input value={action.name} autoFocus onChange={(event) =>
                    setAction({ ...action, name: event.target.value })} onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.nativeEvent.isComposing) renameStory(story, action.name);
                    }} />
                </label>
                <div className="profile-actions">
                  <button type="button" className="sheet-button" onClick={() => setAction(null)}>Hủy</button>
                  <button type="button" className="primary-button" disabled={!action.name.trim()}
                    onClick={() => renameStory(story, action.name)}>Lưu tên</button>
                </div>
              </div>
            ) : (
              <>
                <div className="profile-row">
                  <div>
                    <strong>{story.name}</strong>
                    <p>{story.characters.length} nhân vật{story.id === activeStoryId && " · Đang dùng"}</p>
                  </div>
                  <div className="profile-actions">
                    <button type="button" className="sheet-button" aria-label={`Đổi tên ${story.name}`} disabled={Boolean(action)}
                      onClick={() => { setNotice(""); setAction({ kind: "rename", id: story.id, name: story.name }); }}>
                      <Pencil size={15} /> Đổi tên
                    </button>
                    <button type="button" className="sheet-button profile-danger" aria-label={`Xóa ${story.name}`}
                      disabled={Boolean(action)} onClick={() => { setNotice(""); setAction({ kind: "delete", id: story.id }); }}>
                      <Trash2 size={15} /> Xóa
                    </button>
                  </div>
                </div>
                {action?.kind === "delete" && action.id === story.id && (
                  <div className="profile-confirm">
                    <p>Xóa “{story.name}” cùng nhân vật, xưng hô, thuật ngữ và ghi nhớ của hồ sơ này?</p>
                    {stories.length === 1 && <p>Ứng dụng sẽ mở một hồ sơ trống sau khi xóa.</p>}
                    <div className="profile-actions">
                      <button type="button" className="sheet-button" autoFocus onClick={() => setAction(null)}>Giữ lại</button>
                      <button type="button" className="primary-button profile-danger-action" onClick={() => deleteStory(story, index)}>
                        Xác nhận xóa
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      <div className="profile-status">
        {saveStatus === "error" ? (
          <>
            <p role="alert">Trình duyệt chưa lưu được hồ sơ.</p>
            <button type="button" className="sheet-button" onClick={onRetrySave}>Thử lưu lại</button>
          </>
        ) : <p role="status">{saveStatus === "saving" ? "Đang lưu hồ sơ…" : notice}</p>}
      </div>
    </dialog>
  );
}
