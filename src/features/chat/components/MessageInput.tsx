import { useState, useRef, useEffect, useLayoutEffect, useId, useCallback, type KeyboardEvent, type ClipboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { Send, Square, Plus, X, BookOpen, Loader2, FileText, Upload, Mic, Info } from 'lucide-react';
import { clsx } from 'clsx';
import { useChat } from '../../../hooks/useChat';
import { useAppSelector, useAppDispatch } from '../../../app/hooks';
import { requestEdit, showToast } from '../../../app/uiSlice';
import { PromptLibraryPanel } from '../../prompts/PromptLibraryPanel';
import { ModelSelector } from './ModelSelector';
import { ChatErrorNotice } from './ChatErrorNotice';
import { ReplyRecoveryBanner } from './ReplyRecoveryBanner';
import { CostHint } from './CostHint';
import { MemoryNotice } from '../../memory/MemoryNotice';
import { useCostEstimate } from '../useCostEstimate';
import { AutoTip } from './AutoTip';
import { useVoiceTyping, VOICE_ERROR_COPY, VOICE_NOTE_COPY } from '../useVoiceTyping';
import { useIsTemporaryChat } from '../useTemporaryChat';
import { isServerMessageId } from '../streamErrors';
import { ATTACHMENT_ACCEPT, ATTACHMENT_TYPES_LABEL, attachmentLabel, isAcceptedFile } from '../attachmentTypes';

const MAX_CHARS   = 4000;
const MAX_FILES   = 5;
const MAX_FILE_MB = 10;

/** True when a drag carries files (not text or a link being dragged around the page). */
const dragHasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

interface MessageInputProps {
  /** When set, new chats are created inside this project (ChatGPT-style). */
  projectId?: string | null;
  /** 'hero' centres in the empty-state; 'docked' pins to the bottom of an active chat. */
  variant?: 'docked' | 'hero';
}

export function MessageInput({ projectId = null, variant = 'docked' }: MessageInputProps) {
  const dispatch    = useAppDispatch();
  const [value, setValue]     = useState('');
  const [files, setFiles]     = useState<File[]>([]);
  const [showPrompts, setShowPrompts] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { sendMessage, retryTurn, stopGeneration } = useChat();
  const isStreaming  = useAppSelector((s) => s.streaming.isStreaming);
  const stopping     = useAppSelector((s) => s.streaming.stopping);
  const activeChatId = useAppSelector((s) => s.chat.activeChatId);
  const selectedModel = useAppSelector((s) => s.chat.selectedModel);
  const hintId       = useId();
  const estimate     = useCostEstimate({ content: value, files, model: selectedModel, chatId: activeChatId, projectId });
  const outOfCredits = useAppSelector((s) => s.chat.outOfCredits);
  // The notice already says "out of credits" with a link; don't repeat it in the footer.
  const creditsNoticeShown = useAppSelector((s) => s.chat.streamError?.code === 'INSUFFICIENT_CREDITS');
  const messages     = useAppSelector((s) => s.chat.activeMessages);
  const composerFill = useAppSelector((s) => s.ui.composerFill);
  const temporary    = useIsTemporaryChat();
  const overlayRef   = useRef<HTMLDivElement>(null);
  /** Where the caret goes after a programmatic change (a starter card, dictation). */
  const caretRef     = useRef<number | null>(null);

  // F014: voice typing. Interim words show greyed at the cursor through an overlay that
  // mirrors the textarea (whose own text goes transparent while listening).
  const voice = useVoiceTyping({
    getText: () => {
      const ta = textareaRef.current;
      return { value, start: ta?.selectionStart ?? value.length, end: ta?.selectionEnd ?? value.length };
    },
    setText: (next, caret) => { caretRef.current = caret; setValue(next); },
    maxChars: MAX_CHARS,
  });
  const listening = voice.listening;
  const detachVoice = voice.detach;

  // Restore draft
  useEffect(() => {
    const key = `draft_${activeChatId ?? 'new'}`;
    const saved = localStorage.getItem(key);
    if (saved) setValue(saved);
  }, [activeChatId]);

  // Save draft on change
  useEffect(() => {
    const key = `draft_${activeChatId ?? 'new'}`;
    if (value) localStorage.setItem(key, value);
    else       localStorage.removeItem(key);
  }, [value, activeChatId]);

  // U05: Esc (hooks/useKeyboard) asks for the same Stop as the button.
  const stopRequest = useAppSelector((s) => s.ui.stopRequest);
  const stopSeen    = useRef(stopRequest);
  useEffect(() => {
    if (stopRequest === stopSeen.current) return;
    stopSeen.current = stopRequest;
    void stopGeneration();
  }, [stopRequest, stopGeneration]);

  // U09: a starter card fills the box (never sends) and puts the cursor at the end.
  useEffect(() => {
    if (!composerFill) return;
    detachVoice();
    caretRef.current = composerFill.text.length;
    setValue(composerFill.text);
    textareaRef.current?.focus();
  }, [composerFill, detachVoice]);

  // Grow with the text however it changed (typing, a starter card, dictation), and put
  // the caret where a programmatic change wants it.
  useLayoutEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
    if (caretRef.current !== null) {
      const at = Math.min(caretRef.current, ta.value.length);
      caretRef.current = null;
      ta.setSelectionRange(at, at);
      // Keep the caret in view when the text is taller than the box.
      if (at === ta.value.length) ta.scrollTop = ta.scrollHeight;
    }
    if (overlayRef.current) overlayRef.current.scrollTop = ta.scrollTop;
  }, [value, listening]);

  /** U05: the user's last message, when the Up-arrow shortcut may open its editor (F006 rules). */
  const lastEditableMessageId = (): string | null => {
    if (!activeChatId || temporary || isStreaming) return null;
    const last = [...messages].reverse().find((m) => m.role === 'user');
    if (!last || last.kind === 'summary') return null;
    const id = last._id ?? last.id;
    return isServerMessageId(id) ? id : null;
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && listening) { e.preventDefault(); voice.stop(); return; }
    if (e.key === 'ArrowUp' && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey
      && value === '' && files.length === 0) {
      const id = lastEditableMessageId();
      if (id) { e.preventDefault(); dispatch(requestEdit(id)); }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleSend = () => {
    const trimmed = value.trim();
    if (!trimmed || isStreaming) return;
    // Sending while dictating sends what is on screen and turns the microphone off.
    if (listening) detachVoice();
    setValue('');
    setFiles([]);
    sendMessage(trimmed, projectId, files);
  };

  // Typing into the box while dictating takes over: the microphone stops, the text stays.
  const handleChange = (next: string) => {
    if (listening) detachVoice();
    setValue(next);
  };

  // From the picker, a drop or a paste (F013, contract phase4.md §3). All-or-nothing per
  // batch, as before: a refused file leaves the others for the user to re-pick.
  const handleFiles = useCallback((selected: File[]) => {
    if (selected.length === 0) return;
    if (files.length + selected.length > MAX_FILES) {
      dispatch(showToast({ message: `Maximum ${MAX_FILES} files per message`, type: 'error' }));
      return;
    }
    for (const f of selected) {
      if (f.size > MAX_FILE_MB * 1024 * 1024) {
        dispatch(showToast({ message: `${f.name} exceeds ${MAX_FILE_MB}MB limit`, type: 'error' }));
        return;
      }
      if (!isAcceptedFile(f)) {
        dispatch(showToast({ message: `${f.name}: attach ${ATTACHMENT_TYPES_LABEL}`, type: 'error' }));
        return;
      }
    }
    setFiles((prev) => [...prev, ...selected]);
  }, [files.length, dispatch]);

  // Pasted files and screenshots attach. When the clipboard also carries text (copying
  // from Word or a web page often adds a picture of it), the text is pasted instead.
  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = Array.from(e.clipboardData?.files ?? []);
    if (pasted.length === 0 || e.clipboardData.getData('text/plain')) return;
    e.preventDefault();
    // Screenshots arrive as "image.png" every time: give each a distinct name.
    const named = pasted.map((f, i) => (f.name && f.name !== 'image.png')
      ? f
      : new File([f], `pasted-${Date.now()}${i ? `-${i}` : ''}.${f.type.split('/')[1] || 'png'}`, { type: f.type }));
    handleFiles(named);
  };

  // Drop zone: anywhere over the page while files are dragged. A counter, because
  // dragenter/dragleave fire for every child the pointer crosses.
  const [dragging, setDragging] = useState(false);
  const handleFilesRef = useRef(handleFiles);
  handleFilesRef.current = handleFiles;
  useEffect(() => {
    let depth = 0;
    const enter = (e: DragEvent) => { if (!dragHasFiles(e)) return; e.preventDefault(); depth++; setDragging(true); };
    const over  = (e: DragEvent) => { if (!dragHasFiles(e)) return; e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; };
    const leave = (e: DragEvent) => { if (!dragHasFiles(e)) return; depth = Math.max(0, depth - 1); if (depth === 0) setDragging(false); };
    const drop  = (e: DragEvent) => {
      if (!dragHasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      handleFilesRef.current(Array.from(e.dataTransfer?.files ?? []));
      textareaRef.current?.focus();
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, []);

  const removeFile = (i: number) => setFiles((prev) => prev.filter((_, idx) => idx !== i));

  // Create blob preview URLs once per files change; revoke on cleanup
  const [previews, setPreviews] = useState<(string | null)[]>([]);
  useEffect(() => {
    const urls = files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : null));
    setPreviews(urls);
    return () => { urls.forEach((u) => u && URL.revokeObjectURL(u)); };
  }, [files]);

  return (
    <div className={variant === 'docked' ? 'border-t border-surface-3 px-4 py-3' : ''}>
      <div className="mx-auto max-w-3xl">
        <MemoryNotice />
        <ReplyRecoveryBanner />
        <ChatErrorNotice
          onRetry={(retry) => retryTurn(retry, projectId)}
        />

        {/* File previews */}
        {files.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {files.map((f, i) => (
              <div key={i} className="relative">
                {previews[i] ? (
                  <>
                    <img
                      src={previews[i]!}
                      alt={f.name}
                      className="h-16 w-16 rounded-lg border border-surface-3 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeFile(i)}
                      aria-label={`Remove ${f.name}`}
                      title={`Remove ${f.name}`}
                      className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-gray-700 text-white hover:bg-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:h-6 [@media(pointer:coarse)]:w-6"
                    >
                      <X className="h-2.5 w-2.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <div data-testid="file-chip" className="flex items-center gap-1.5 rounded-lg border border-surface-3 bg-surface-2 px-2 py-1 text-xs text-gray-300">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-gray-500" aria-hidden="true" />
                    <span className="truncate max-w-[120px]">{f.name}</span>
                    <span className="shrink-0 text-[11px] text-gray-500">{attachmentLabel(f)}</span>
                    <button
                      type="button"
                      onClick={() => removeFile(i)}
                      aria-label={`Remove ${f.name}`}
                      title={`Remove ${f.name}`}
                      className="rounded text-gray-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="rounded-3xl border border-surface-3 bg-surface-2 focus-within:border-potato-500">
          <div className="relative">
          {listening && voice.segments && (
            <div
              ref={overlayRef}
              aria-hidden="true"
              data-testid="voice-overlay"
              className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words px-4 pt-3 pb-2 text-sm text-white"
            >
              {voice.segments.head}
              <span data-testid="voice-interim" className="text-gray-500">{voice.segments.interim}</span>
              {voice.segments.tail}
              {'\u200b'}
            </div>
          )}
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => handleChange(e.target.value)}
            onScroll={(e) => { if (overlayRef.current) overlayRef.current.scrollTop = e.currentTarget.scrollTop; }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            data-composer="true"
            placeholder={variant === 'hero' ? 'How can I help you today?' : 'Message PotatoChat...'}
            rows={1}
            maxLength={MAX_CHARS}
            aria-label="Message PotatoChat"
            aria-describedby={hintId}
            style={listening ? { caretColor: 'var(--color-text-primary)' } : undefined}
            className={clsx(
              'relative w-full resize-none bg-transparent px-4 pt-3 pb-2 text-sm placeholder-gray-500 focus:outline-none',
              listening && voice.segments ? 'text-transparent' : 'text-white',
            )}
          />
          </div>

          <div className="flex items-center gap-2 px-3 pb-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach files"
              title="Attach files"
              className="rounded text-gray-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setShowPrompts((v) => !v)}
              aria-label="Prompt library"
              aria-pressed={showPrompts}
              title="Prompt library"
              className={clsx('rounded hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500', showPrompts ? 'text-potato-400' : 'text-gray-500')}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </button>
            {voice.supported && (
              <button
                type="button"
                onClick={() => (listening ? voice.stop() : voice.start())}
                aria-label={listening ? 'Stop voice typing' : 'Voice typing'}
                title={listening ? 'Stop voice typing' : 'Voice typing: speak and your words are typed in'}
                data-testid="voice-button"
                data-listening={listening || undefined}
                className={clsx(
                  'rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500',
                  listening ? 'text-potato-500' : 'text-gray-500 hover:text-white',
                )}
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {listening && (
              <span data-testid="voice-listening" aria-hidden="true" className="inline-flex items-center gap-1.5 text-xs text-gray-400">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 motion-reduce:animate-none" style={{ backgroundColor: 'var(--color-error, #dc2626)' }} />
                  <span className="relative inline-flex h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--color-error, #dc2626)' }} />
                </span>
                Listening
              </span>
            )}
            {/* Announced once when dictation starts. */}
            {voice.supported && <span role="status" className="sr-only" data-testid="voice-status">{listening ? 'Listening' : ''}</span>}

            <div className="flex-1" />

            <ModelSelector direction={variant === 'hero' ? 'down' : 'up'} />

            {value.length > MAX_CHARS * 0.9 && (
              <span className={clsx('text-xs', value.length >= MAX_CHARS ? 'text-red-400' : 'text-yellow-400')}>
                {value.length}/{MAX_CHARS}
              </span>
            )}

            {isStreaming ? (
              <button
                type="button"
                onClick={() => { void stopGeneration(); }}
                disabled={stopping}
                aria-label={stopping ? 'Stopping' : 'Stop generating'}
                title={stopping ? 'Stopping…' : 'Stop generating'}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-white hover:bg-surface-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 disabled:cursor-wait disabled:opacity-70"
              >
                {stopping
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  : <Square className="h-3.5 w-3.5 fill-white" aria-hidden="true" />}
              </button>
            ) : (
              <button
                onClick={handleSend}
                disabled={!value.trim() || outOfCredits}
                aria-label="Send message"
                title={outOfCredits ? 'Out of credits' : 'Send message'}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-potato-600 text-white hover:bg-potato-700 disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {voice.error && (
          <p role="alert" data-testid="voice-error" data-error={voice.error} className="mt-2 flex items-start gap-2 text-xs text-gray-300">
            <Mic className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-500" aria-hidden="true" />
            <span className="min-w-0 flex-1">{VOICE_ERROR_COPY[voice.error]}</span>
            <button
              type="button"
              onClick={voice.clearError}
              aria-label="Dismiss"
              className="shrink-0 rounded text-gray-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </p>
        )}
        {voice.noteVisible && (
          <p role="note" data-testid="voice-note" className="mt-2 flex items-start gap-2 text-xs text-gray-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{VOICE_NOTE_COPY}</span>
            <button
              type="button"
              onClick={voice.dismissNote}
              className="shrink-0 rounded px-1 font-medium text-gray-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
            >
              Got it
            </button>
          </p>
        )}

        <AutoTip />

        {outOfCredits && !creditsNoticeShown ? (
          <p id={hintId} className="mt-2 text-center text-xs text-red-400">
            You&apos;re out of credits.{' '}
            <Link to="/usage" className="underline hover:text-red-300">Buy credits</Link> or wait for the free top-up.
          </p>
        ) : (
          <CostHint id={hintId} estimate={estimate} active={!!value.trim() || files.length > 0} />
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ATTACHMENT_ACCEPT}
          className="hidden"
          data-testid="file-input"
          onChange={(e) => { handleFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }}
        />
      </div>

      {dragging && (
        <div
          data-testid="drop-zone"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-surface-0/80 p-6 backdrop-blur-sm"
        >
          <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-potato-500 bg-surface-1 px-8 py-10 text-center">
            <Upload className="h-8 w-8 text-potato-500" aria-hidden="true" />
            <p className="text-sm font-medium text-white">Drop files to attach</p>
            <p className="text-xs text-gray-400">{ATTACHMENT_TYPES_LABEL}, up to {MAX_FILE_MB} MB each</p>
          </div>
        </div>
      )}

      {/* Prompt library panel */}
      {showPrompts && (
        <div className="mx-auto mt-2 max-w-3xl">
          <PromptLibraryPanel
            onSelect={(content) => {
              setValue(content);
              setShowPrompts(false);
              textareaRef.current?.focus();
            }}
          />
        </div>
      )}
    </div>
  );
}
