import { memo, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Paperclip, Brain, ScrollText } from 'lucide-react';
import { clsx } from 'clsx';
import type { Message, Attachment } from '../../../types/chat.types';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { requestEdit } from '../../../app/uiSlice';
import { ModelAttribution } from './ModelAttribution';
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
    <ul className="flex flex-wrap justify-end gap-2" aria-label="Attachments">
      {named.map((a, i) => (
        <li key={i} className="flex max-w-full items-center gap-2 rounded-[14px] border border-line px-3 py-2 text-[13px] text-fg">
          <Paperclip className="h-3.5 w-3.5 shrink-0 text-fg-secondary" aria-hidden="true" />
          <span className="truncate">{a.filename}</span>
          {a.truncated && (
            <span
              data-testid="attachment-truncated"
              className="shrink-0 rounded px-1.5 py-0.5 text-[11px]"
              style={{ backgroundColor: 'var(--color-warning-bg)', color: 'var(--color-warning-text, #b45309)' }}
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
      className="inline-flex min-h-11 items-center gap-1 self-start rounded text-xs text-fg-secondary hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
    >
      <Brain className="h-3 w-3" aria-hidden="true" /> Memory updated
    </Link>
  );
}

function AttachmentImages({ attachments }: { attachments: Attachment[] }) {
  const images = attachments.filter((a) => a.mime_type?.startsWith('image/') && a.s3_url);
  if (!images.length) return null;
  return (
    <div className="flex flex-wrap justify-end gap-2">
      {images.map((img, i) => (
        <a key={i} href={img.s3_url} target="_blank" rel="noopener noreferrer" title={img.filename}>
          <img
            src={img.s3_url}
            alt={img.filename}
            className="max-h-48 max-w-full rounded-2xl border border-line object-cover sm:max-w-xs"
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
          'mb-7 rounded-2xl border border-line bg-surface-1 p-4 transition-shadow',
          highlighted && 'ring-2 ring-potato-500',
        )}
      >
        <h3 id={`summary-${msgId}`} className="mb-2 flex items-center gap-2 text-sm font-medium text-white">
          <ScrollText className="h-4 w-4 text-fg-secondary" aria-hidden="true" /> Summary of the previous chat
        </h3>
        <p className="mb-3 text-xs text-gray-500">The model reads this summary in place of the earlier messages.</p>
        <div className="prose prose-invert prose-sm max-w-none">
          <Markdown content={message.content} math={mathOn ? 'typeset' : 'source'} />
        </div>
      </section>
    );
  }

  const prose = 'prose prose-invert max-w-none text-[15px] leading-[1.65] prose-p:my-0 prose-headings:mb-2 prose-headings:mt-4 [&>*]:mb-0 [&>*+*]:mt-3';

  if (isUser) {
    return (
      <div
        data-message-role={message.role}
        data-message-id={msgId}
        data-highlighted={highlighted || undefined}
        className={clsx(
          'group mb-4 flex flex-col items-end gap-2 rounded-2xl transition-shadow',
          highlighted && 'ring-2 ring-potato-500 ring-offset-4 ring-offset-surface-0',
        )}
      >
        {message.attachments && message.attachments.length > 0 && (
          <>
            <AttachmentImages attachments={message.attachments} />
            <AttachmentNames attachments={message.attachments} />
          </>
        )}

        {editing ? (
          <div className="w-full sm:max-w-[85%]">
            <MessageEditor
              initial={message.content}
              hasAttachments={(message.attachments?.length ?? 0) > 0}
              onCancel={cancelEdit}
              onSubmit={(content) => editAndSend(msgId, content)}
            />
          </div>
        ) : (
          <div data-testid="user-bubble" className="max-w-[85%] break-words rounded-[22px] bg-bubble px-[18px] py-3 text-[15px] leading-normal text-fg sm:max-w-[70%]">
            <span className="whitespace-pre-wrap">{message.content}</span>
          </div>
        )}

        {!readOnly && !editing && <UserMessageActions message={message} onEdit={() => setEditing(true)} />}
      </div>
    );
  }

  // A reply: no bubble, full width of the reading column (contract phase6.md §2).
  return (
    <article
      data-message-role={message.role}
      data-message-id={msgId}
      data-highlighted={highlighted || undefined}
      className={clsx(
        'group mb-7 flex min-w-0 flex-col gap-3 rounded-xl transition-shadow',
        highlighted && 'ring-2 ring-potato-500 ring-offset-4 ring-offset-surface-0',
      )}
    >
      <ModelAttribution
        model={message.model}
        modelName={message.model_name}
        requestedModel={message.requested_model}
        routeReason={message.route_reason}
        routedFrom={message.routed_from}
        questionType={message.question_type}
      />

      {message.thinking_content && <ThinkingBlock content={message.thinking_content} />}

      {message.attachments && message.attachments.length > 0 && (
        <>
          <AttachmentImages attachments={message.attachments} />
          <AttachmentNames attachments={message.attachments} />
        </>
      )}

      {message.content?.trim() && (
        <div className={prose}>
          <Markdown content={message.content} math={mathOn ? 'typeset' : 'source'} />
        </div>
      )}

      {/* Generated / edited image output */}
      {message.image_asset_id && !message.image_url && !message.image_error && (
        <div className="flex items-center gap-2 text-xs text-fg-secondary">
          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          Generating image…
        </div>
      )}
      {!message.image_url && message.image_error && (
        <div className="text-xs text-red-400">{message.image_error}</div>
      )}
      {message.image_url && (
        <div>
          <a href={message.image_url} target="_blank" rel="noopener noreferrer" title="View full size">
            <img
              src={message.image_url}
              alt="Generated"
              className="max-w-sm rounded-2xl border border-line"
              style={{ maxWidth: '100%' }}
            />
          </a>
        </div>
      )}

      {!readOnly && message.memory_updated && <MemoryMarker />}
      <MessageActions message={message} regenerate={regenerate} readOnly={readOnly} />
    </article>
  );
});
