import { memo, useState } from 'react';
import { Paperclip } from 'lucide-react';
import { clsx } from 'clsx';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import type { Message, Attachment } from '../../../types/chat.types';
import { useAppSelector } from '../../../app/hooks';
import { Avatar } from '../../../components/ui/Avatar';
import { ModelAttribution } from './ModelAttribution';
import { useModelLookup } from '../useModelLookup';
import { ThinkingBlock } from './ThinkingBlock';
import { MessageActions, type RegenerateTarget } from './MessageActions';
import { UserMessageActions } from './UserMessageActions';
import { MessageEditor } from './MessageEditor';
import { useBranch } from '../useBranch';

// Module-level so ReactMarkdown sees stable plugin arrays between renders.
const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_KATEX   = [[rehypeKatex, { throwOnError: false }]] as NonNullable<React.ComponentProps<typeof ReactMarkdown>['rehypePlugins']>;
const REHYPE_NONE: NonNullable<React.ComponentProps<typeof ReactMarkdown>['rehypePlugins']> = [];

/**
 * A shared chat (contract phase3.md §3) lists attachments by name and type only, with no
 * file URL: show those as labels instead of broken images.
 */
function AttachmentNames({ attachments }: { attachments: Attachment[] }) {
  const named = attachments.filter((a) => !a.s3_url);
  if (!named.length) return null;
  return (
    <ul className="mb-2 flex flex-wrap justify-end gap-2" aria-label="Attachments">
      {named.map((a, i) => (
        <li key={i} className="flex max-w-full items-center gap-1.5 rounded-lg border border-surface-3 bg-surface-1 px-2.5 py-1 text-xs text-gray-400">
          <Paperclip className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{a.filename}</span>
        </li>
      ))}
    </ul>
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
}

/**
 * Memoised: ChatArea re-renders on every streamed token, and none of that touches
 * the settled bubbles above the typing indicator.
 */
export const MessageBubble = memo(function MessageBubble({ message, regenerate, readOnly = false }: MessageBubbleProps) {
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

  return (
    <div data-message-role={message.role} className={clsx('group mb-6 flex gap-3', isUser && 'flex-row-reverse')}>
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
            onCancel={() => setEditing(false)}
            onSubmit={(content) => editAndSend(msgId, content)}
          />
        )}

        {(isUser || message.content?.trim()) && !(isUser && editing) && (
          <div className={clsx(isUser ? 'rounded-2xl bg-surface-2 px-4 py-3 text-sm text-white' : 'prose prose-invert prose-sm max-w-none')}>
            {isUser ? (
              <span className="whitespace-pre-wrap">{message.content}</span>
            ) : (
              <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={mathOn ? REHYPE_KATEX : REHYPE_NONE}>
                {message.content}
              </ReactMarkdown>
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

        {!isUser && <MessageActions message={message} regenerate={regenerate} readOnly={readOnly} />}
        {isUser && !readOnly && !editing && <UserMessageActions message={message} onEdit={() => setEditing(true)} />}
      </div>
    </div>
  );
});
