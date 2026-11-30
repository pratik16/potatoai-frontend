import { clsx } from 'clsx';
import { Copy, Pencil, GitBranch } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { showToast } from '../../../app/uiSlice';
import { isServerMessageId } from '../../../hooks/useChat';
import type { Message } from '../../../types/chat.types';
import { useBranch } from '../useBranch';
import { useIsTemporaryChat } from '../useTemporaryChat';
import { iconButton } from './MessageActions';

interface UserMessageActionsProps {
  message: Message;
  onEdit:  () => void;
}

/**
 * Actions under the user's own message (F006, contract phase3.md §5): Copy, Edit (into a
 * new chat) and Branch from here. Same reveal rules as the reply actions (U01).
 */
export function UserMessageActions({ message, onEdit }: UserMessageActionsProps) {
  const dispatch    = useAppDispatch();
  const chatId      = useAppSelector((s) => s.chat.activeChatId);
  const isStreaming = useAppSelector((s) => s.streaming.isStreaming);
  const { branchFrom, isBranching } = useBranch();
  // F007: a temporary chat can't be copied into a new chat (Edit and Branch both do that).
  const temporary   = useIsTemporaryChat();

  const msgId   = message._id ?? message.id;
  // Right after a send the message carries its optimistic id until the refetch lands.
  const synced  = !!chatId && isServerMessageId(msgId);
  const blocked = !synced || isStreaming || isBranching;
  const why     = isStreaming ? 'Wait for the current reply to finish' : !synced ? 'Saving this message…' : null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      dispatch(showToast({ message: 'Copied to clipboard', type: 'success' }));
    } catch {
      dispatch(showToast({ message: "Couldn't copy. Select the text and copy it instead.", type: 'error' }));
    }
  };

  return (
    <div
      role="group"
      aria-label="Message actions"
      data-testid="message-actions"
      className={clsx(
        '-mr-2.5 -mt-1 flex items-center justify-end gap-0.5 opacity-100 transition-opacity',
        '[@media(hover:hover)_and_(pointer:fine)]:opacity-0 group-hover:opacity-100 focus-within:opacity-100',
      )}
    >
      <button type="button" onClick={copy} aria-label="Copy message" title="Copy message" className={iconButton}>
        <Copy className="h-[17px] w-[17px]" aria-hidden="true" />
      </button>
      {!temporary && (<>
      <button
        type="button"
        onClick={() => { if (!blocked) onEdit(); }}
        aria-label="Edit message"
        title={why ?? 'Edit: sends your changed message in a new chat'}
        aria-disabled={blocked || undefined}
        className={iconButton}
      >
        <Pencil className="h-[17px] w-[17px]" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => { if (!blocked) void branchFrom(msgId); }}
        aria-label="Branch from here"
        title={why ?? 'Branch from here: a new chat with everything up to this message'}
        aria-disabled={blocked || undefined}
        aria-busy={isBranching || undefined}
        className={iconButton}
      >
        <GitBranch className="h-[17px] w-[17px]" aria-hidden="true" />
      </button>
      </>)}
    </div>
  );
}
