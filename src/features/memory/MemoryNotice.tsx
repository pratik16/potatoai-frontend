import { Link } from 'react-router-dom';
import { Brain, X } from 'lucide-react';
import { useAppSelector } from '../../app/hooks';
import { useGetMemoriesQuery, useMarkMemoryNoticeSeenMutation } from './memoryApi';

/**
 * The one-time "Memory is on" notice (F011, contract phase4.md §5): memory is on by
 * default for every account, so say so once, with where to manage it. Hidden while
 * loading, on any error, once seen, and when memory is off.
 */
export function MemoryNotice() {
  const signedIn = useAppSelector((s) => s.auth.isAuthenticated);
  const { data } = useGetMemoriesQuery(undefined, { skip: !signedIn });
  const [markSeen] = useMarkMemoryNoticeSeenMutation();

  if (!data || data.notice_seen || !data.enabled) return null;
  const dismiss = () => { void markSeen(); };

  return (
    <div
      role="note"
      aria-label="Memory is on"
      data-testid="memory-notice"
      className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-surface-3 bg-surface-1 px-3 py-2.5 text-sm"
    >
      <Brain className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />
      <p className="min-w-0 flex-1 basis-48 text-gray-300">
        Memory is on: the assistant remembers useful facts across chats. Manage or turn off in Settings.
      </p>
      <div className="flex shrink-0 items-center gap-2">
        <Link
          to="/settings?section=memory"
          onClick={dismiss}
          className="inline-flex h-8 items-center rounded-lg bg-surface-3 px-3 text-xs font-medium text-white hover:bg-surface-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
        >
          Manage
        </Link>
        <button
          type="button"
          onClick={dismiss}
          className="inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-medium text-gray-300 hover:bg-surface-2 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" /> Got it
        </button>
      </div>
    </div>
  );
}
