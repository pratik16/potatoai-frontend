import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * F014 (contract phase5.md §6): dictation into the composer with the browser's own speech
 * recognition (Web Speech API). No server call, no dependency, never sends by itself.
 *
 * Not every browser has it: Chrome, Edge and Safari do (prefixed `webkitSpeechRecognition`),
 * Firefox does not, so the button is hidden there. Chrome and Edge send the audio to their
 * vendor's speech service, which is why it needs a connection.
 */

// The DOM lib in TypeScript 5.x doesn't ship these: the slice we use, typed here.
interface RecognitionAlternative { transcript: string }
interface RecognitionResult { readonly isFinal: boolean; readonly length: number; [i: number]: RecognitionAlternative }
interface RecognitionResultList { readonly length: number; [i: number]: RecognitionResult }
interface RecognitionResultEvent extends Event { readonly resultIndex: number; readonly results: RecognitionResultList }
interface RecognitionErrorEvent extends Event { readonly error: string }
interface Recognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror:  ((e: RecognitionErrorEvent) => void) | null;
  onend:    (() => void) | null;
  onstart:  (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type VoiceError = 'denied' | 'no-speech' | 'network' | 'no-mic' | 'language' | 'failed';

export const VOICE_ERROR_COPY: Record<VoiceError, string> = {
  denied:    'Microphone access is blocked. Allow it in the site settings next to the address bar, then try again.',
  'no-speech': "Didn't hear anything. Try again and start speaking once it says Listening.",
  network:   'Voice typing needs a connection.',
  'no-mic':  'No microphone found. Check that one is connected, then try again.',
  language:  "Voice typing isn't available for this language in your browser.",
  failed:    'Voice typing stopped unexpectedly. Try again.',
};

export const VOICE_NOTE_COPY = "Your browser converts speech to text; in Chrome this uses Google's speech service.";

/** 30s with nothing heard stops dictation (contract §6). */
export const SILENCE_MS = 30_000;
const NOTE_KEY = 'voice_typing_note_seen';
const MAX_RESTARTS = 20;

function mapError(code: string): VoiceError | null {
  switch (code) {
    case 'aborted':                return null;
    case 'not-allowed':
    case 'service-not-allowed':    return 'denied';
    case 'no-speech':              return 'no-speech';
    case 'network':                return 'network';
    case 'audio-capture':          return 'no-mic';
    case 'language-not-supported': return 'language';
    default:                       return 'failed';
  }
}

const needsSpace = (left: string, right: string) => !!left && !!right && !/\s$/.test(left) && !/^\s/.test(right);
const joinText = (left: string, right: string) => (needsSpace(left, right) ? `${left} ${right}` : left + right);
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function readNoteSeen(): boolean {
  try { return window.localStorage.getItem(NOTE_KEY) === '1'; } catch { return false; }
}
function writeNoteSeen(): void {
  try { window.localStorage.setItem(NOTE_KEY, '1'); } catch { /* private mode: shows again next time */ }
}

/** What the composer shows while dictating: committed text, the greyed interim words, the rest. */
export interface VoiceSegments { head: string; interim: string; tail: string }

interface Options {
  /** The composer's current text and caret, read when dictation starts. */
  getText:      () => { value: string; start: number; end: number };
  /** Writes the composer text (head + interim + tail), clipped to maxChars by the caller's limit. */
  setText:      (value: string, caret: number) => void;
  maxChars:     number;
}

export function useVoiceTyping({ getText, setText, maxChars }: Options) {
  const [supported] = useState(() => recognitionCtor() !== null);
  const [listening, setListening] = useState(false);
  const [segments, setSegments]   = useState<VoiceSegments | null>(null);
  const [error, setError]         = useState<VoiceError | null>(null);
  const [noteVisible, setNoteVisible] = useState(false);

  const recRef      = useRef<Recognition | null>(null);
  const beforeRef   = useRef('');
  const afterRef    = useRef('');
  /** Final words from earlier recognition sessions (Chrome ends a session on its own now and then). */
  const finalsRef   = useRef('');
  const heardAtRef  = useRef(0);
  const wantedRef   = useRef(false);
  const restartsRef = useRef(0);
  const errorRef    = useRef<VoiceError | null>(null);
  const optsRef     = useRef({ getText, setText, maxChars });
  optsRef.current   = { getText, setText, maxChars };

  const write = useCallback((finals: string, interim: string) => {
    const head = joinText(beforeRef.current, finals);
    const shownInterim = interim ? (needsSpace(head, interim) ? ` ${interim}` : interim) : '';
    const spoken = finals || interim;
    const tail = spoken && needsSpace(head + shownInterim, afterRef.current) ? ` ${afterRef.current}` : afterRef.current;
    const { maxChars: max } = optsRef.current;
    const full = (head + shownInterim + tail).slice(0, max);
    // Clip each part the same way so the overlay lines up with the textarea.
    const h = head.slice(0, max);
    const i = shownInterim.slice(0, Math.max(0, max - h.length));
    const t = tail.slice(0, Math.max(0, max - h.length - i.length));
    setSegments({ head: h, interim: i, tail: t });
    optsRef.current.setText(full, h.length + i.length);
  }, []);

  const finish = useCallback(() => {
    wantedRef.current = false;
    const rec = recRef.current;
    recRef.current = null;
    if (rec) { rec.onresult = null; rec.onerror = null; rec.onend = null; rec.onstart = null; }
    setListening(false);
    setSegments(null);
  }, []);

  const begin = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = document.documentElement.lang || navigator.language || 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    // This session's final words; folded into finalsRef when it ends (results repeat per event).
    let sessionFinals = '';

    rec.onresult = (e) => {
      heardAtRef.current = Date.now();
      let finals = '';
      let interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        const text = clean(r[0]?.transcript ?? '');
        if (!text) continue;
        if (r.isFinal) finals = joinText(finals, text);
        else interim = joinText(interim, text);
      }
      sessionFinals = finals;
      write(joinText(finalsRef.current, finals), interim);
    };
    rec.onerror = (e) => {
      const mapped = mapError(e.error);
      if (mapped) { errorRef.current = mapped; setError(mapped); wantedRef.current = false; }
    };
    rec.onend = () => {
      finalsRef.current = joinText(finalsRef.current, sessionFinals);
      // Drop any interim words the browser never finalised; keep what was committed.
      write(finalsRef.current, '');
      const quietFor = Date.now() - heardAtRef.current;
      if (wantedRef.current && !errorRef.current && quietFor < SILENCE_MS && restartsRef.current < MAX_RESTARTS) {
        // The browser ended the session by itself (Chrome does after a pause): carry on.
        restartsRef.current += 1;
        try { beginRef.current(); return; } catch { /* fall through to finish */ }
      }
      finish();
    };

    recRef.current = rec;
    rec.start();
  }, [write, finish]);
  const beginRef = useRef(begin);
  beginRef.current = begin;

  const start = useCallback(() => {
    if (!supported || recRef.current) return;
    setError(null);
    errorRef.current = null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setError('network');
      return;
    }
    const { value, start: s, end } = optsRef.current.getText();
    beforeRef.current = value.slice(0, s);
    afterRef.current  = value.slice(end);
    finalsRef.current = '';
    heardAtRef.current = Date.now();
    restartsRef.current = 0;
    wantedRef.current = true;
    if (!readNoteSeen()) { setNoteVisible(true); writeNoteSeen(); }
    try {
      begin();
      setListening(true);
      setSegments({ head: beforeRef.current, interim: '', tail: afterRef.current });
    } catch {
      wantedRef.current = false;
      recRef.current = null;
      setError('failed');
    }
  }, [supported, begin]);

  /** Stops listening; the browser finalises what it heard, then onend tidies up. */
  const stop = useCallback(() => {
    wantedRef.current = false;
    const rec = recRef.current;
    if (!rec) return;
    try { rec.stop(); } catch { finish(); }
  }, [finish]);

  /**
   * Stops at once and keeps the text exactly as shown (interim words included): the user
   * typed into the box or sent the message, so whatever the browser still has is dropped.
   */
  const detach = useCallback(() => {
    const rec = recRef.current;
    finish();
    try { rec?.abort(); } catch { /* already ended */ }
  }, [finish]);

  // 30s with nothing heard ends it.
  useEffect(() => {
    if (!listening) return;
    const t = window.setInterval(() => {
      if (Date.now() - heardAtRef.current >= SILENCE_MS) stop();
    }, 1000);
    return () => window.clearInterval(t);
  }, [listening, stop]);

  // Leaving the composer (another page) never leaves the microphone on.
  useEffect(() => () => {
    const rec = recRef.current;
    recRef.current = null;
    wantedRef.current = false;
    if (rec) { rec.onresult = null; rec.onerror = null; rec.onend = null; try { rec.abort(); } catch { /* ended */ } }
  }, []);

  return {
    supported, listening, segments, error, noteVisible,
    start, stop, detach,
    clearError: () => setError(null),
    dismissNote: () => setNoteVisible(false),
  };
}
