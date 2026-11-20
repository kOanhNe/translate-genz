import { Keyboard, Languages } from "lucide-react";

export function Header({ onOpenShortcuts }: { onOpenShortcuts: () => void }) {
  return (
    <header className="workspace-header">
      <div>
        <a className="wordmark" href="#main-app">
          <span className="wordmark-icon"><Languages size={20} strokeWidth={1.8} /></span>
          <span>Translate <strong>Gen Z</strong></span>
        </a>
        <button type="button" className="quiet-button shortcuts-link" onClick={onOpenShortcuts}>
          <Keyboard size={17} /> Phím tắt
        </button>
      </div>
    </header>
  );
}
