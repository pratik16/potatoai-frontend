import { WifiOff, Loader2 } from 'lucide-react';
import { useAppSelector } from '../../../app/hooks';

/**
 * U07 (contract phase2.md §1): the stream is gone but the reply is still being written
 * server-side, and we are reading it back by polling. Clears when the reply finishes
 * (done, stopped or error), because the streaming slice leaves polling mode then.
 * No banner while polling only because Stop's grace period ran out.
 */
export function ReplyRecoveryBanner() {
  const mode         = useAppSelector((s) => s.streaming.mode);
  const reason       = useAppSelector((s) => s.streaming.pollReason);
  const isStreaming  = useAppSelector((s) => s.streaming.isStreaming);
  const streamChatId = useAppSelector((s) => s.streaming.chatId);
  const activeChatId = useAppSelector((s) => s.chat.activeChatId);
  const isOnline     = useAppSelector((s) => s.ui.isOnline);

  if (!isStreaming || mode !== 'polling' || reason === 'stopping' || streamChatId !== activeChatId) return null;

  const dropped = reason === 'dropped';
  return (
    <div
      role="status"
      data-testid="reply-recovery"
      data-reason={reason}
      className="mb-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm"
      style={{ backgroundColor: 'var(--color-warning-bg)', color: 'var(--color-warning-text)' }}
    >
      {dropped
        ? <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        : <Loader2 className="h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
      <p className="min-w-0 flex-1">
        {dropped ? 'Connection lost. Your reply is still being written.' : 'Your reply is still being written.'}
        {dropped && !isOnline && <span className="block text-xs opacity-80">It will appear here when you&apos;re back online.</span>}
      </p>
    </div>
  );
}
