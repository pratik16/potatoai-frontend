import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { format } from 'date-fns';
import { Link2Off, WifiOff } from 'lucide-react';
import { Spinner } from '../components/ui/Spinner';
import { Button } from '../components/ui/Button';
import { BrandLogo } from '../components/BrandLogo';
import { MessageBubble } from '../features/chat/components/MessageBubble';
import { useTheme } from '../hooks/useTheme';
import type { ApiErrorBody } from '../utils/apiError';
import { isReadingAloud, stopReadAloud } from '../features/chat/readAloud';
import type { Attachment, Message } from '../types/chat.types';

/** One message as `GET /api/shared/{token}` returns it (contract phase3.md §3): no thinking, no costs. */
interface SharedMessage {
  id:          string;
  role:        'user' | 'assistant';
  content:     string;
  model:       string | null;
  model_name?: string | null;
  artifacts?:  unknown[];
  /** Name and type only, never a file URL. */
  attachments?: { name?: string; filename?: string; type?: string; mime_type?: string }[];
  created_at:  string;
}

interface SharedChatData {
  title:       string;
  model:       string | null;
  messages:    SharedMessage[];
  /** The snapshot cutoff, when the API sends it. */
  updated_at?: string | null;
  shared_at?:  string | null;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready'; data: SharedChatData }
  /** SHARE_NOT_FOUND / SHARE_REVOKED, or a bare 404/410 from an older API. */
  | { kind: 'gone'; code: 'SHARE_NOT_FOUND' | 'SHARE_REVOKED' }
  | { kind: 'offline' }
  | { kind: 'error' };

function toMessage(m: SharedMessage): Message {
  const attachments: Attachment[] = (m.attachments ?? []).map((a) => ({
    filename:  a.name ?? a.filename ?? 'Attachment',
    mime_type: a.type ?? a.mime_type ?? '',
    s3_url:    '',
  }));
  return {
    id: m.id, _id: m.id, chat_id: '', role: m.role, content: m.content,
    model: m.model, model_name: m.model_name ?? null,
    thinking_content: null, artifacts: [], attachments,
    input_tokens: null, output_tokens: null, credits_deducted: null,
    edited_at: null, is_branch_root: false, created_at: m.created_at,
  };
}

/**
 * Public read-only view of a shared chat (A16, contract phase3.md §3). Never indexed
 * (the API also sends X-Robots-Tag). Branches on the API code: SHARE_NOT_FOUND vs
 * SHARE_REVOKED, and tells a network failure apart from a dead link.
 */
export default function SharedChatPage() {
  useTheme();
  const { token } = useParams<{ token: string }>();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  const load = useCallback(async (signal?: AbortSignal) => {
    setState({ kind: 'loading' });
    try {
      const res = await fetch(`/api/shared/${encodeURIComponent(token ?? '')}`, {
        headers: { Accept: 'application/json' },
        signal,
      });
      const body = await res.json().catch(() => null) as (SharedChatData & ApiErrorBody) | null;
      if (res.ok && body) { setState({ kind: 'ready', data: body }); return; }
      if (body?.code === 'SHARE_REVOKED' || res.status === 410) { setState({ kind: 'gone', code: 'SHARE_REVOKED' }); return; }
      if (body?.code === 'SHARE_NOT_FOUND' || res.status === 404) { setState({ kind: 'gone', code: 'SHARE_NOT_FOUND' }); return; }
      setState({ kind: 'error' });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      setState({ kind: navigator.onLine ? 'error' : 'offline' });
    }
  }, [token]);

  // U12 here too: Esc stops a reply being read aloud, and so does leaving the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && isReadingAloud()) stopReadAloud();
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); stopReadAloud(); };
  }, []);

  useEffect(() => {
    const ctl = new AbortController();
    void load(ctl.signal);
    return () => ctl.abort();
  }, [load]);

  const head = (
    <Helmet>
      <title>{state.kind === 'ready' ? `${state.data.title || 'Shared chat'} — PotatoChat` : 'Shared chat — PotatoChat'}</title>
      <meta name="robots" content="noindex, nofollow" />
    </Helmet>
  );

  if (state.kind === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-0" role="status" aria-label="Loading shared chat">
        {head}
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (state.kind !== 'ready') {
    const copy = {
      SHARE_REVOKED:   { title: 'Sharing was turned off', body: 'The owner stopped sharing this chat, so the link no longer works.' },
      SHARE_NOT_FOUND: { title: 'Link not found',          body: "This link doesn't match any shared chat. Check that it was copied in full." },
      offline:         { title: "You're offline",          body: 'Reconnect to the internet, then try again.' },
      error:           { title: "Couldn't load this chat", body: 'Something went wrong on our side. Please try again in a moment.' },
    }[state.kind === 'gone' ? state.code : state.kind];
    const retryable = state.kind === 'offline' || state.kind === 'error';
    const Icon = state.kind === 'offline' ? WifiOff : Link2Off;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-surface-0 px-4 text-center" data-testid="shared-error" data-code={state.kind === 'gone' ? state.code : state.kind}>
        {head}
        <Icon className="mb-4 h-10 w-10 text-gray-500" aria-hidden="true" />
        <h1 className="mb-2 text-2xl font-bold text-white">{copy.title}</h1>
        <p className="mb-6 max-w-sm text-gray-400">{copy.body}</p>
        {retryable && <Button type="button" onClick={() => void load()} className="mb-4 min-h-11">Try again</Button>}
        {state.kind === 'error' && (
          <p className="mb-4 text-sm text-gray-400">
            <Link to="/status" className="text-potato-500 underline hover:text-potato-400">Check our status page</Link>
          </p>
        )}
        <Link to="/login" className="text-sm text-potato-500 hover:text-potato-400">Sign in to PotatoChat →</Link>
      </div>
    );
  }

  const { data } = state;
  const cutoff = data.updated_at ?? data.shared_at ?? null;
  const cutoffDate = cutoff ? new Date(cutoff) : null;

  return (
    <div className="flex min-h-screen flex-col bg-surface-0">
      {head}
      <header className="sticky top-0 z-10 border-b border-line bg-surface-0 px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <BrandLogo size="sm" />
          <Link
            to="/register"
            className="shrink-0 inline-flex min-h-11 items-center rounded-full bg-potato-600 px-4 text-sm font-medium text-on-primary hover:bg-potato-700"
          >
            Get started free
          </Link>
        </div>
      </header>

      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
        <h1 className="break-words text-xl font-semibold text-white">{data.title || 'Shared chat'}</h1>
        <p className="mt-1 text-sm text-gray-500" data-testid="shared-meta">
          Shared conversation
          {cutoffDate && !Number.isNaN(cutoffDate.getTime()) && ` · as of ${format(cutoffDate, 'd MMM yyyy, HH:mm')}`}
        </p>
      </div>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 sm:px-6">
        {data.messages.length === 0 ? (
          <p className="text-sm text-gray-400">This shared chat has no messages yet.</p>
        ) : (
          data.messages.map((msg) => <MessageBubble key={msg.id} message={toMessage(msg)} readOnly />)
        )}
      </main>

      <div className="border-t border-line bg-surface-1 px-4 py-6 text-center sm:px-6">
        <p className="mb-3 text-sm text-gray-400">Continue this conversation with your own account</p>
        <Link
          to="/register"
          className="inline-flex min-h-11 items-center rounded-full bg-potato-600 px-6 text-sm font-medium text-on-primary hover:bg-potato-700"
        >
          Create a free account →
        </Link>
      </div>
    </div>
  );
}
