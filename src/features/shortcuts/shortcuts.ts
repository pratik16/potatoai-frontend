/**
 * U05 (contract phase5.md §3): the app's keyboard shortcuts, in one place for the handler
 * (hooks/useKeyboard.ts), the composer and the shortcuts dialog.
 *
 * Browser defaults these meet (Chrome, Edge, Firefox, Safari). A page's keydown handler
 * runs before the browser's own shortcut and preventDefault() cancels it, except for each
 * browser's reserved set (new/close tab or window, reopen tab, switch tab, quit), which this
 * app never uses.
 *  - Ctrl/Cmd+K: Chrome/Edge focus the address bar, Firefox the web search box; all three
 *    hand it to the page first (the same key GitHub and Slack use). Safari: no default.
 *  - Ctrl/Cmd+Shift+O: Chrome bookmark manager, Edge favourites, Firefox Library. Not
 *    reserved, so the page gets it (ChatGPT uses the same key). Safari: no default.
 *  - Ctrl/Cmd+Shift+S (sidebar, existing): Firefox "Take screenshot". If a Firefox build
 *    takes it first, the alternative is the sidebar's open/close button.
 *  - Ctrl/Cmd+/ and "?": no browser default. "?" only fires outside text fields.
 *  - Esc: in fullscreen the browser uses the first press to leave fullscreen; the Stop
 *    button is the alternative. Otherwise it reaches the page.
 *  - Up arrow: only in the empty composer, where it has no other job.
 * On a Mac the modifier is Cmd (Ctrl+K there is the text field's "delete to end of line").
 */

/** Mac, iPhone and iPad keyboards use Cmd where others use Ctrl. */
export function isMacLike(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform || nav.platform || nav.userAgent || '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/** The app's modifier for this keyboard: Cmd on a Mac, Ctrl elsewhere. */
export function hasMod(e: { metaKey: boolean; ctrlKey: boolean }, mac = isMacLike()): boolean {
  return mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
}

export interface ShortcutRow {
  /** Key caps in order, e.g. ['Mod', 'Shift', 'O']; 'Mod' becomes ⌘ or Ctrl. */
  keys:   string[];
  label:  string;
  /** Extra context, shown under the label. */
  note?:  string;
  /** A second way to press it, shown as "or …". */
  alt?:   string[];
}

export const SHORTCUTS: ShortcutRow[] = [
  { keys: ['Mod', 'K'],          label: 'Search chats', note: 'Opens the sidebar on small screens' },
  { keys: ['Mod', 'Shift', 'O'], label: 'New chat' },
  { keys: ['Esc'],               label: 'Stop the reply being written', note: 'Also stops reading aloud. In fullscreen, press it twice' },
  { keys: ['↑'],                 label: 'Edit your last message', note: 'In an empty message box' },
  { keys: ['Enter'],             label: 'Send message' },
  { keys: ['Shift', 'Enter'],    label: 'New line' },
  { keys: ['Mod', 'Shift', 'S'], label: 'Show or hide the sidebar', note: 'If Firefox takes it for a screenshot, use the sidebar button' },
  { keys: ['?'],                 label: 'Keyboard shortcuts', alt: ['Mod', '/'], note: '? works outside text fields' },
];

export function keyLabel(key: string, mac = isMacLike()): string {
  if (key === 'Mod')   return mac ? '⌘' : 'Ctrl';
  if (key === 'Shift') return mac ? '⇧' : 'Shift';
  return key;
}

/** Spoken name for a key cap, for the dialog's screen-reader text. */
export function keyName(key: string, mac = isMacLike()): string {
  if (key === 'Mod') return mac ? 'Command' : 'Control';
  if (key === '↑')   return 'Up arrow';
  if (key === '?')   return 'Question mark';
  if (key === 'Esc') return 'Escape';
  return key;
}

/** True when focus is in something that takes typed text. */
export function isTextEntry(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) {
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file', 'image'].includes(el.type);
  }
  return (el as HTMLElement).isContentEditable === true;
}
