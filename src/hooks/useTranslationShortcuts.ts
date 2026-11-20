import { useEffect } from "react";

export interface TranslationShortcutsOptions {
  onTranslate?: () => void;
  onStopTranslate?: () => void;
  onCopy?: () => void;
  onFocusInput?: () => void;
  onFocusCharacterInput?: () => void;
  onClearSource?: () => void;
  onCycleStyle?: () => void;
  onToggleShortcutsModal?: () => void;
  onCloseShortcutsModal?: () => void;
  canTranslate?: boolean;
  isTranslating?: boolean;
}

export function useTranslationShortcuts({
  onTranslate,
  onStopTranslate,
  onCopy,
  onFocusInput,
  onFocusCharacterInput,
  onClearSource,
  onCycleStyle,
  onToggleShortcutsModal,
  onCloseShortcutsModal,
  canTranslate = true,
  isTranslating = false
}: TranslationShortcutsOptions) {
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.repeat || e.defaultPrevented) return;
      if (e.key === "Escape" && onCloseShortcutsModal) {
        e.preventDefault();
        onCloseShortcutsModal();
        return;
      }

      // 0. Escape: Stop translation immediately if translating
      if (e.key === "Escape" && isTranslating && onStopTranslate) {
        e.preventDefault();
        onStopTranslate();
        return;
      }

      // 1. Ctrl + Enter: Translate AI Premium
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (canTranslate && onTranslate) {
          onTranslate();
        }
        return;
      }

      // 2. Alt + C: Copy translated result
      if (e.altKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        onCopy?.();
        return;
      }

      // 4. Alt + I: Focus source text input
      if (e.altKey && e.key.toLowerCase() === "i") {
        e.preventDefault();
        onFocusInput?.();
        return;
      }

      // 5. Alt + N: Focus original name input in Character Form
      if (e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        onFocusCharacterInput?.();
        return;
      }

      // 6. Alt + E: Clear source text input
      if (e.altKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        onClearSource?.();
        return;
      }

      // 7. Alt + T: Cycle translation styles
      if (e.altKey && e.key.toLowerCase() === "t") {
        e.preventDefault();
        onCycleStyle?.();
        return;
      }

      // 8. Alt + K: Toggle Keyboard Shortcuts Modal
      if (e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onToggleShortcutsModal?.();
        return;
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, [
    onTranslate,
    onStopTranslate,
    onCopy,
    onFocusInput,
    onFocusCharacterInput,
    onClearSource,
    onCycleStyle,
    onToggleShortcutsModal,
    onCloseShortcutsModal,
    canTranslate,
    isTranslating
  ]);
}
