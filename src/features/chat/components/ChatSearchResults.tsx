import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, FolderKanban, MessageSquareText, WifiOff } from 'lucide-react';
import { clsx } from 'clsx';
import { useAppSelector } from '../../../app/hooks';
import { useSearchChatsQuery } from '../chatApi';
import { Spinner } from '../../../components/ui/Spinner';
import { asApiError, isNetworkError } from '../../../utils/apiError';
import type { ChatSearchResult } from '../../../types/chat.types';
import { MESSAGE_PARAM } from '../searchTarget';

/** Contract phase4.md §1: the server answers 2-200 characters; shorter filters titles locally. */
export const SEARCH_MIN_CHARS = 2;
export const SEARCH_MAX_CHARS = 200;
export const SEARCH_DEBOUNCE_MS = 300;

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&#039;': "'" };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|#x27|#039);/g, (m) => ENTITIES[m] ?? m);

/**
 * The API's snippet is HTML-escaped except `<mark>` tags. It is never injected as HTML:
 * it is split on the tags and each piece rendered as text, so nothing in a message can
 * become markup here even if the escaping were ever wrong.
 */
function Snippet({ html }: { html: string }) {
  const parts = html.split(/(<mark>|<\/mark>)/);
  let marked = false;
  return (
    <>
      {parts.map((p, i) => {
        if (p === '<mark>') { marked = true; return null; }
        if (p === '</mark>') { marked = false; return null; }
        const text = decode(p);
        return marked
          ? <mark key={i} className="rounded-sm bg-potato-500/25 px-0.5 text-white">{text}</mark>
          : <Fragment key={i}>{text}</Fragment>;
      })}
    </>
  );
}

function errorCopy(err: unknown): { text: string; offline: boolean } {
  if (isNetworkError(err)) return { text: "You're offline. Search needs a connection.", offline: true };
  const { status, data } = asApiError(err);
  if (data?.code === 'SEARCH_QUERY_INVALID') return { text: `Type between ${SEARCH_MIN_CHARS} and ${SEARCH_MAX_CHARS} characters.`, offline: false };
  if (status === 429) return { text: 'Too many searches. Wait a moment, then keep typing.', offline: false };
  return { text: "Search isn't working right now. Try again in a moment.", offline: false };
}

function ResultItem({ r, active, onOpen }: { r: ChatSearchResult; active: boolean; onOpen?: () => void }) {
  const to = r.match === 'message' && r.message_id
    ? `/chat/${r.chat_id}?${MESSAGE_PARAM}=${encodeURIComponent(r.message_id)}`
    : `/chat/${r.chat_id}`;
  return (
    <li>
      <Link
        to={to}
        onClick={onOpen}
        data-testid="search-result"
        data-match={r.match}
        className={clsx(
          'block rounded-lg px-2 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500',
          active ? 'bg-surface-3' : 'hover:bg-surface-2',
        )}
      >
        <span className="flex items-center gap-1.5">
          {r.project_id && <FolderKanban className="h-3 w-3 shrink-0 text-fg-secondary" aria-label="In a project" />}
          <span className="truncate text-white">
            {r.match === 'title' && r.snippet ? <Snippet html={r.snippet} /> : (r.title || 'New chat')}
          </span>
        </span>
        {r.match === 'message' && r.snippet && (
          <span className="mt-0.5 line-clamp-2 flex gap-1 text-xs text-gray-500">
            <MessageSquareText className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">
              <span className="sr-only">{r.role === 'assistant' ? 'Reply: ' : 'You wrote: '}</span>
              <Snippet html={r.snippet} />
            </span>
          </span>
        )}
      </Link>
    </li>
  );
}

interface PageProps {
  q:        string;
  cursor:   string | null;
  isLast:   boolean;
  onMore:   (cursor: string) => void;
  onOpen?:  () => void;
}

/** One page of results; the last page offers the next one. */
function ResultsPage({ q, cursor, isLast, onMore, onOpen }: PageProps) {
  const activeChatId = useAppSelector((s) => s.chat.activeChatId);
  const { data, error, isFetching, isError, refetch } = useSearchChatsQuery({ q, cursor });
  const first = cursor === null;

  if (isError) {
    const { text, offline } = errorCopy(error);
    return (
      <div role="alert" data-testid="search-error" className="mt-3 flex items-start gap-2 px-2 text-xs text-gray-400">
        {offline
          ? <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          : <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--color-error, #dc2626)' }} aria-hidden="true" />}
        <span className="flex-1">
          {text}{' '}
          <button type="button" onClick={() => { void refetch(); }} className="text-potato-500 underline hover:text-potato-400">Retry</button>
        </span>
      </div>
    );
  }

  if (!data) {
    return (
      <p role="status" className="mt-3 flex items-center gap-2 px-2 text-xs text-gray-500">
        <Spinner className="h-3.5 w-3.5" /> Searching…
      </p>
    );
  }

  if (first && data.results.length === 0) {
    return (
      <p role="status" data-testid="search-empty" className="mt-3 px-2 text-xs text-gray-500">
        No chats match &ldquo;{q}&rdquo;.
      </p>
    );
  }

  return (
    <>
      <ul className={clsx('flex flex-col gap-0.5', isFetching && 'opacity-60')}>
        {data.results.map((r) => (
          <ResultItem key={`${r.chat_id}:${r.message_id ?? 't'}`} r={r} active={r.chat_id === activeChatId} onOpen={onOpen} />
        ))}
      </ul>
      {isLast && data.next_cursor && (
        <button
          type="button"
          onClick={() => onMore(data.next_cursor!)}
          className="mt-1 w-full rounded-lg px-2 py-1.5 text-left text-xs text-potato-500 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
        >
          More results
        </button>
      )}
    </>
  );
}

/**
 * Server search results in the sidebar (F003 / A08, contract phase4.md §1): title and
 * message matches across the caller's chats, best match per chat, newest relevant first.
 * A message match opens the chat at that message and highlights it.
 */
export function ChatSearchResults({ q, onOpen }: { q: string; onOpen?: () => void }) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  useEffect(() => { setCursors([null]); }, [q]);

  return (
    <section aria-label={`Search results for ${q}`} data-testid="search-results" className="pb-2">
      <p className="mb-1 mt-2 px-1 text-xs font-semibold uppercase tracking-widest text-gray-600">Results</p>
      {cursors.map((c, i) => (
        <ResultsPage
          key={c ?? 'first'}
          q={q}
          cursor={c}
          isLast={i === cursors.length - 1}
          onMore={(next) => setCursors((prev) => [...prev, next])}
          onOpen={onOpen}
        />
      ))}
    </section>
  );
}
