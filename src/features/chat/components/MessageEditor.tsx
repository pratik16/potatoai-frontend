import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { useAppSelector } from '../../../app/hooks';

interface MessageEditorProps {
  initial:        string;
  hasAttachments: boolean;
  onCancel:       () => void;
  /** Resolves true when the new chat was made (the caller navigates away). */
  onSubmit:       (content: string) => Promise<boolean>;
}

/**
 * Inline editor for a user message (F006). Saving never rewrites this chat: it opens a
 * new chat with every message before this one, and sends the edited text there.
 */
export function MessageEditor({ initial, hasAttachments, onCancel, onSubmit }: MessageEditorProps) {
  const [text, setText]       = useState(initial);
  const [pending, setPending] = useState(false);
  const isOnline = useAppSelector((s) => s.ui.isOnline);
  const ref    = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  // Grow with the text, up to a cap.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, [text]);

  const content = text.trim();
  const canSave = content.length > 0 && !pending && isOnline;

  const save = async () => {
    if (!canSave) return;
    setPending(true);
    const ok = await onSubmit(content);
    if (!ok) setPending(false);
  };

  return (
    <form
      data-testid="message-editor"
      onSubmit={(e) => { e.preventDefault(); void save(); }}
      className="w-full rounded-2xl border border-surface-3 bg-surface-1 p-3"
    >
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void save(); }
        }}
        aria-label="Edit message"
        aria-describedby={hintId}
        rows={2}
        className="w-full resize-none bg-transparent text-sm text-white placeholder-gray-500 focus:outline-none"
      />
      <p id={hintId} className="mt-2 text-xs text-gray-500">
        Sending opens a new chat with the messages before this one, then your edited message. This chat stays as it is.
        {hasAttachments && ' Files attached to this message are not sent again.'}
        {!isOnline && " You're offline."}
      </p>
      <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} className="min-h-11 sm:min-h-0">Cancel</Button>
        <Button type="submit" size="sm" loading={pending} disabled={!canSave} className="min-h-11 sm:min-h-0">
          Send in new chat
        </Button>
      </div>
    </form>
  );
}
