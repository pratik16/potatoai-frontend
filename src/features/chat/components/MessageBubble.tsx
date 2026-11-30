import { memo, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Paperclip, Brain, ScrollText } from 'lucide-react';
import { clsx } from 'clsx';
import type { Message, Attachment } from '../../../types/chat.types';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { requestEdit } from '../../../app/uiSlice';
import { Avatar } from '../../../components/ui/Avatar';
import { ModelAttribution } from './ModelAttribution';
import { useModelLookup } from '../useModelLookup';
import { ThinkingBlock } from './ThinkingBlock';
import { MessageActions, type RegenerateTarget } from './MessageActions';
import { UserMessageActions } from './UserMessageActions';
import { MessageEditor } from './MessageEditor';
import { useBranch } from '../useBranch';
import { Markdown } from './markdown/Markdown';

/**
 * Files other than shown images, by name. A shared chat (contract phase3.md §3) lists
 * every attachment this way (no file URL). Phase 4 §3: a file whose text was cut at
 * 50,000 characters says so, since the model only read the start of it.
 */
function AttachmentNames({ attachments }: { attachments: Attachment[] }) {
  const named = attachments.filter((a) => !a.s3_url || !a.mime_type?.startsWith('image/'));
  if (!named.length) return null;
  return (
    <ul className="mb-2 flex flex-wrap justify-end gap-2" aria-label="Attachments">
      {named.map((a, i) => (
        <li key={i} className="flex max-w-full items-center gap-1.5 rounded-lg border border-surface-3 bg-surface-1 px-2.5 py-1 text-xs text-gray-400">
          <Paperclip className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{a.filename}</span>
          {a.truncated && (
            <span
              data-testid="attachment-truncated"
              className="shrink-0 rounded bg-surface-3 px-1.5 py-0.5 text-[11px]"
              style={{ color: 'var(--color-warning-text, #b45309)' }}
              title="The file is longer than the AI can read at once (50,000 characters, or 500 rows of a spreadsheet). It read only the first part."
            >
              truncated
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** F011: the turn saved or removed a memory (phase4.md §5). Links to where memories are managed. */
function MemoryMarker() {
  return (
    <Link
      to="/settings?section=memory"
      data-testid="memory-updated"
      className="mt-1 inline-flex items-center gap-1 rounded text-xs text-gray-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
    >
      <Brain className="h-3 w-3" aria-hidden="true" /> Memory updated
    </Link>
  );
}

function AttachmentImages({ attachments }: { attachments: Attachment[] }) {
  const images = attachments.filter((a) => a.mime_type?.startsWith('image/') && a.s3_url);
  if (!images.length) return null;
  return (
    <div className="mb-2 flex flex-wrap gap-2">
      {images.map((img, i) => (
        <a key={i} href={img.s3_url} target="_blank" rel="noopener noreferrer" title={img.filename}>
          <img
            src={img.s3_url}
            alt={img.filename}
            className="max-h-48 max-w-xs rounded-xl border border-white/10 object-cover shadow"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
        </a>
      ))}
    </div>
  );
}

interface MessageBubbleProps {
  message:     Message;
  /** Where Regenerate points for this reply; null/undefined hides it. */
  regenerate?: RegenerateTarget | null;
  /** Shared-chat view: no rating, no regenerate. */
  readOnly?:   boolean;
  /** Opened from a search result (phase4.md §1): ringed for a few seconds. */
  highlighted?: boolean;
}

/**
 * Memoised: ChatArea re-renders on every streamed token, and none of that touches
 * the settled bubbles above the typing indicator.
 */
export const MessageBubble = memo(function MessageBubble({ message, regenerate, readOnly = false, highlighted = false }: MessageBubbleProps) {
  const user = useAppSelector((s) => s.auth.user);
  // A03 "Math rendering". Undefined (an older stored session) means the API default: on.
  // Off still parses $…$ with remark-math, so the source is shown verbatim as code
  // instead of being mangled by markdown escapes, just without KaTeX typesetting.
  const mathOn = user?.math_rendering !== false;
  const isUser = message.role === 'user';
  const lookup = useModelLookup();
  const answered = lookup(message.model);
  // F006: Edit opens the text inline; saving sends it into a new branch chat.
  const [editing, setEditing] = useState(false);
  const { editAndSend } = useBranch();
  const msgId = message._id ?? message.id;
  const dispatch = useAppDispatch();
  // U05: Up arrow in the empty composer opens this message's editor (MessageInput decides
  // whether it is editable). Consumed here once the row is on screen.
  const editRequested = useAppSelector((s) => isUser && !readOnly && s.ui.editRequest === msgId);
  useEffect(() => {
    if (!editRequested) return;
    setEditing(true);
    dispatch(requestEdit(null));
  }, [editRequested, dispatch]);
  const cancelEdit = () => {
    setEditing(false);
    // Back to the composer, where the shortcut came from (or where typing continues).
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) document.querySelector<HTMLElement>('[data-composer]')?.focus();
    });
  };

  // G03 (phase4.md §4): the chat continued from a summary opens with it, as its own card.
  if (message.kind === 'summary') {
    return (
      <section
        data-message-role={message.role}
        data-message-id={msgId}
        data-testid="summary-card"
        aria-labelledby={`summary-${msgId}`}
        className={clsx(
          'mb-6 rounded-xl border border-surface-3 bg-surface-1 p-4 transition-shadow',
          highlighted && 'ring-2 ring-potato-500',
        )}
      >
        <h3 id={`summary-${msgId}`} className="mb-2 flex items-center gap-2 text-sm font-medium text-white">
          <ScrollText className="h-4 w-4 text-potato-500" aria-hidden="true" /> Summary of the previous chat
        </h3>
        <p className="mb-3 text-xs text-gray-500">The model reads this summary in place of the earlier messages.</p>
        <div className="prose prose-invert prose-sm max-w-none">
          <Markdown content={message.content} math={mathOn ? 'typeset' : 'source'} />
        </div>
      </section>
    );
  }

  return (
    <div
      data-message-role={message.role}
      data-message-id={msgId}
      data-highlighted={highlighted || undefined}
      className={clsx(
        'group mb-6 flex gap-3 rounded-xl transition-shadow',
        isUser && 'flex-row-reverse',
        highlighted && 'ring-2 ring-potato-500 ring-offset-4 ring-offset-surface-0',
      )}
    >
      {isUser ? (
        <Avatar src={user?.avatar_url} name={user?.full_name ?? user?.username} size="sm" />
      ) : (
        <div
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
          style={{ backgroundColor: answered?.colour ?? '#7c3aed' }}
          aria-hidden="true"
        >
          {(message.model_name || answered?.name || 'AI')[0]}
        </div>
      )}

      <div className={clsx(editing ? 'w-full max-w-[90%] sm:max-w-[75%]' : 'max-w-[75%]', 'min-w-0')}>
        {!isUser && (
          <ModelAttribution
            model={message.model}
            modelName={message.model_name}
            requestedModel={message.requested_model}
            routeReason={message.route_reason}
            routedFrom={message.routed_from}
            questionType={message.question_type}
          />
        )}

        {message.thinking_content && <ThinkingBlock content={message.thinking_content} />}

        {/* Uploaded image attachments */}
        {message.attachments && message.attachments.length > 0 && (
          <>
            <AttachmentImages attachments={message.attachments} />
            <AttachmentNames attachments={message.attachments} />
          </>
        )}

        {isUser && editing && (
          <MessageEditor
            initial={message.content}
            hasAttachments={(message.attachments?.length ?? 0) > 0}
            onCancel={cancelEdit}
            onSubmit={(content) => editAndSend(msgId, content)}
          />
        )}

        {(isUser || message.content?.trim()) && !(isUser && editing) && (
          <div className={clsx(isUser ? 'rounded-2xl bg-surface-2 px-4 py-3 text-sm text-white' : 'prose prose-invert prose-sm max-w-none')}>
            {isUser ? (
              <span className="whitespace-pre-wrap">{message.content}</span>
            ) : (
              <Markdown content={message.content} math={mathOn ? 'typeset' : 'source'} />
            )}
          </div>
        )}

        {/* Generated / edited image output */}
        {!isUser && message.image_asset_id && !message.image_url && !message.image_error && (
          <div className="mt-3 flex items-center gap-2 text-xs text-gray-400">
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            Generating image…
          </div>
        )}
        {!isUser && !message.image_url && message.image_error && (
          <div className="mt-3 text-xs text-red-400">{message.image_error}</div>
        )}
        {!isUser && message.image_url && (
          <div className="mt-3">
            <a href={message.image_url} target="_blank" rel="noopener noreferrer" title="View full size">
              <img
                src={message.image_url}
                alt="Generated"
                className="max-w-sm rounded-xl border border-white/10 shadow-lg"
                style={{ maxWidth: '100%' }}
              />
            </a>
          </div>
        )}

        {!isUser && !readOnly && message.memory_updated && <MemoryMarker />}
        {!isUser && <MessageActions message={message} regenerate={regenerate} readOnly={readOnly} />}
        {isUser && !readOnly && !editing && <UserMessageActions message={message} onEdit={() => setEditing(true)} />}
      </div>
    </div>
  );
});
