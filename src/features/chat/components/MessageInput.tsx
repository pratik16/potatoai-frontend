import { useState, useRef, useEffect, useId, useCallback, type KeyboardEvent, type ClipboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { Send, Square, Plus, X, BookOpen, Loader2, FileText, Upload } from 'lucide-react';
import { clsx } from 'clsx';
import { useChat } from '../../../hooks/useChat';
import { useAppSelector, useAppDispatch } from '../../../app/hooks';
import { showToast } from '../../../app/uiSlice';
import { PromptLibraryPanel } from '../../prompts/PromptLibraryPanel';
import { ModelSelector } from './ModelSelector';
import { ChatErrorNotice } from './ChatErrorNotice';
import { ReplyRecoveryBanner } from './ReplyRecoveryBanner';
import { CostHint } from './CostHint';
import { MemoryNotice } from '../../memory/MemoryNotice';
import { useCostEstimate } from '../useCostEstimate';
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

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const handleSend = () => {
    const trimmed = value.trim();
    if (!trimmed || isStreaming) return;
    setValue('');
    setFiles([]);
    sendMessage(trimmed, projectId, files);
  };

  const handleInput = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 200)}px`;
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
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onInput={handleInput}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={variant === 'hero' ? 'How can I help you today?' : 'Message PotatoChat...'}
            rows={1}
            maxLength={MAX_CHARS}
            aria-label="Message PotatoChat"
            aria-describedby={hintId}
            className="w-full resize-none bg-transparent px-4 pt-3 pb-2 text-sm text-white placeholder-gray-500 focus:outline-none"
          />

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
