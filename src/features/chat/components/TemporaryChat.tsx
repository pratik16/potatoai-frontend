import { Ghost } from 'lucide-react';
import { topBarPill } from './topBarStyles';
import { clsx } from 'clsx';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { setNewChatTemporary } from '../chatSlice';

/** F007 (contract phase4.md §2): the facts, as the backend keeps them. */
export const TEMPORARY_CHAT_COPY = 'Temporary chat: not saved to your history, not used for memory, deleted after 24 hours.';

/** Shown on the new-chat screen while the toggle is on, and at the top of a temporary chat. */
export function TemporaryChatBanner({ className }: { className?: string }) {
  return (
    <div
      role="note"
      data-testid="temporary-banner"
      className={clsx('flex items-start gap-2 rounded-xl border border-dashed border-line-strong px-3 py-2 text-xs text-fg-secondary', className)}
    >
      <Ghost className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{TEMPORARY_CHAT_COPY}</span>
    </div>
  );
}

/** The new-chat screen's switch. Stays on for new chats this session until switched off. */
export function TemporaryChatToggle() {
  const dispatch = useAppDispatch();
  const on = useAppSelector((s) => s.chat.newChatTemporary);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => dispatch(setNewChatTemporary(!on))}
      data-testid="temporary-toggle"
      title={on ? 'Turn off temporary chat' : 'Start a temporary chat'}
      className={clsx(topBarPill, on && 'border-transparent bg-toggled text-toggled-fg hover:bg-toggled')}
    >
      <Ghost className="h-4 w-4" aria-hidden="true" />
      Temporary chat
    </button>
  );
}
