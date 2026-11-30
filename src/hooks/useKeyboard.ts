import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from 'react-redux';
import type { RootState } from '../app/store';
import { useAppDispatch } from '../app/hooks';
import { requestSearchFocus, requestStop, setKeyboardShortcutsOpen, toggleKeyboardShortcuts, toggleSidebar } from '../app/uiSlice';
import { hasMod, isMacLike, isTextEntry } from '../features/shortcuts/shortcuts';
import { isReadingAloud, stopReadAloud } from '../features/chat/readAloud';

/** A dialog, menu or listbox is open: it owns Esc. */
function overlayOpen(): boolean {
  return !!document.querySelector('[aria-modal="true"], [role="menu"], [role="listbox"]');
}

/**
 * App-wide shortcuts (U05, contract phase5.md §3). Window listener, so it runs after any
 * element's own handler: a field that handles a key first (and calls preventDefault) wins.
 * Nothing fires during an IME composition.
 */
export function useKeyboard() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const store    = useStore<RootState>();

  useEffect(() => {
    const mac = isMacLike();
    const handler = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const mod = hasMod(e, mac) && !e.altKey;

      if (mod && !e.shiftKey && key === 'k') {
        e.preventDefault();
        dispatch(requestSearchFocus());
        return;
      }
      if (mod && e.shiftKey && key === 'o') {
        e.preventDefault();
        dispatch(setKeyboardShortcutsOpen(false));
        navigate('/chat/new');
        return;
      }
      if (mod && e.shiftKey && key === 's') { e.preventDefault(); dispatch(toggleSidebar()); return; }
      if (mod && (key === '/' || e.code === 'Slash')) { e.preventDefault(); dispatch(toggleKeyboardShortcuts()); return; }

      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTextEntry(document.activeElement)) {
        if (overlayOpen()) return;
        e.preventDefault();
        dispatch(setKeyboardShortcutsOpen(true));
        return;
      }

      if (e.key === 'Escape' && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // Dialogs, menus, the message editor, rename fields and the search box keep their
        // own Esc. The composer is the one text field where Esc means "stop".
        if (overlayOpen()) return;
        const active = document.activeElement as HTMLElement | null;
        if (isTextEntry(active) && !active?.hasAttribute('data-composer')) return;
        const streaming = store.getState().streaming;
        let handled = false;
        // Stopped by the composer, which owns the stream (keeps useChat out of the main bundle).
        if (streaming.isStreaming && !streaming.stopping) { dispatch(requestStop()); handled = true; }
        if (isReadingAloud()) { stopReadAloud(); handled = true; }
        if (handled) e.preventDefault();
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [dispatch, navigate, store]);
}
