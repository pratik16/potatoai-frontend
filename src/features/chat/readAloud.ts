import { useSyncExternalStore } from 'react';
import { chunkForSpeech, toSpeakableText } from '../../utils/speakableText';

/**
 * U12 (contract phase5.md §5): read a reply aloud with the browser's `speechSynthesis`.
 * No server call. One reply speaks at a time: starting another, pressing the button again,
 * Esc, or leaving the chat stops it. Long replies are spoken in sentence-sized chunks, one
 * utterance after another, because Chrome silently cuts a single utterance off after ~15s.
 * The markdown-to-speech rules live in utils/speakableText.ts (mirrored by the RN app).
 */

export const isReadAloudSupported = (): boolean =>
  typeof window !== 'undefined' && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function';

// ── One speaker for the whole page ──────────────────────────────────────────────

let speakingId: string | null = null;
let session = 0;
/** Held so Chrome doesn't garbage-collect the utterance and drop its `end` event. */
let current: SpeechSynthesisUtterance | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function setSpeaking(id: string | null) {
  if (speakingId === id) return;
  speakingId = id;
  emit();
}

export function stopReadAloud(): void {
  session += 1;
  if (current) { current.onend = null; current.onerror = null; current = null; }
  if (isReadAloudSupported()) window.speechSynthesis.cancel();
  setSpeaking(null);
}

export function isReadingAloud(): boolean {
  return speakingId !== null;
}

/** Reads `markdown` aloud as message `id`, stopping anything already being read. */
export function readAloud(id: string, markdown: string): void {
  if (!isReadAloudSupported()) return;
  stopReadAloud();
  const chunks = chunkForSpeech(toSpeakableText(markdown));
  if (chunks.length === 0) return;
  const mine = session;
  const lang = document.documentElement.lang || navigator.language;
  setSpeaking(id);

  const speakNext = (i: number) => {
    if (mine !== session) return;
    if (i >= chunks.length) { current = null; setSpeaking(null); return; }
    const u = new SpeechSynthesisUtterance(chunks[i]);
    if (lang) u.lang = lang;
    u.onend = () => speakNext(i + 1);
    // 'interrupted'/'canceled' come from our own cancel(); anything else ends the read.
    u.onerror = () => { if (mine === session) { current = null; setSpeaking(null); } };
    current = u;
    window.speechSynthesis.speak(u);
  };
  speakNext(0);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** The id of the reply being read aloud, or null. */
export function useReadingAloudId(): string | null {
  return useSyncExternalStore(subscribe, () => speakingId, () => null);
}

// A reload or a closed tab: Chrome can keep talking after the page is gone.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { if (speakingId) stopReadAloud(); });
}
