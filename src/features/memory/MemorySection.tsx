import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Brain, Pencil, Trash2, WifiOff } from 'lucide-react';
import { useAppDispatch } from '../../app/hooks';
import { showToast } from '../../app/uiSlice';
import { updateUser } from '../auth/authSlice';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Spinner } from '../../components/ui/Spinner';
import { ToggleRow } from '../settings/components/ToggleRow';
import { asApiError, isNetworkError } from '../../utils/apiError';
import { formatChatDate } from '../../utils/formatDate';
import type { Memory } from '../../types/memory.types';
import {
  MEMORY_MAX_CHARS, MEMORY_MAX_COUNT,
  useDeleteAllMemoriesMutation, useDeleteMemoryMutation, useGetMemoriesQuery, useSetMemoryEnabledMutation,
  useUpdateMemoryMutation,
} from './memoryApi';

const OFFLINE = "You're offline. Reconnect and try again.";

function failCopy(err: unknown, fallback: string): string {
  if (isNetworkError(err)) return OFFLINE;
  const code = asApiError(err).data?.code;
  if (code === 'NOT_FOUND') return 'That memory no longer exists.';
  if (code === 'MEMORY_TEXT_INVALID') return `A memory needs 1 to ${MEMORY_MAX_CHARS} characters.`;
  return fallback;
}

/** Characters as the API counts them (code points), so an emoji isn't counted twice. */
const charCount = (s: string) => Array.from(s).length;

function MemoryRow({ memory }: { memory: Memory }) {
  const dispatch = useAppDispatch();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(memory.text);
  const [error, setError] = useState<string | null>(null);
  const [update, { isLoading: saving }] = useUpdateMemoryMutation();
  const [remove, { isLoading: deleting }] = useDeleteMemoryMutation();
  const inputId = `memory-${memory.id}`;
  const count = charCount(text.trim());
  const tooLong = count > MEMORY_MAX_CHARS;

  const save = async () => {
    const value = text.trim();
    if (!value || tooLong) { setError(`A memory needs 1 to ${MEMORY_MAX_CHARS} characters.`); return; }
    if (value === memory.text) { setEditing(false); return; }
    try {
      await update({ id: memory.id, text: value }).unwrap();
      setEditing(false);
      setError(null);
    } catch (err) {
      setError(failCopy(err, "Couldn't save the change. Please try again."));
    }
  };

  const del = async () => {
    try {
      await remove(memory.id).unwrap();
      dispatch(showToast({ message: 'Memory deleted', type: 'success' }));
    } catch (err) {
      dispatch(showToast({ message: failCopy(err, "Couldn't delete that memory. Please try again."), type: 'error' }));
    }
  };

  if (editing) {
    return (
      <li className="py-3" data-testid="memory-row">
        <label htmlFor={inputId} className="sr-only">Edit memory</label>
        <textarea
          id={inputId}
          value={text}
          onChange={(e) => { setText(e.target.value); setError(null); }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { setEditing(false); setText(memory.text); setError(null); }
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void save(); }
          }}
          rows={3}
          autoFocus
          aria-invalid={!!error || tooLong || undefined}
          aria-describedby={`${inputId}-hint`}
          className="w-full resize-y rounded-lg border border-surface-3 bg-surface-2 px-3 py-2 text-sm text-white focus:border-potato-500 focus:outline-none"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p id={`${inputId}-hint`} className={tooLong || error ? 'flex-1 text-xs text-red-400' : 'flex-1 text-xs text-gray-500'} role={error ? 'alert' : undefined}>
            {error ?? `${count}/${MEMORY_MAX_CHARS}`}
          </p>
          <Button type="button" size="sm" variant="secondary" onClick={() => { setEditing(false); setText(memory.text); setError(null); }}>
            Cancel
          </Button>
          <Button type="button" size="sm" loading={saving} disabled={tooLong || !text.trim()} onClick={() => { void save(); }}>
            Save
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-start gap-3 py-3" data-testid="memory-row">
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm text-white">{memory.text}</p>
        <p className="mt-0.5 text-xs text-gray-500">
          Saved {formatChatDate(memory.created_at)}
          {memory.source_chat_id && (
            <> · <Link to={`/chat/${memory.source_chat_id}`} className="hover:text-white hover:underline">from a chat</Link></>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Edit memory: ${memory.text.slice(0, 60)}`}
          title="Edit"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-surface-2 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => { void del(); }}
          disabled={deleting}
          aria-label={`Delete memory: ${memory.text.slice(0, 60)}`}
          title="Delete"
          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-surface-2 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 disabled:opacity-50 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

/**
 * Settings > Memory (F011, contract phase4.md §5): on/off, every saved memory with edit
 * and delete, and delete all. Memory is on by default for every account.
 */
export function MemorySection() {
  const dispatch = useAppDispatch();
  const { data, error, isLoading, isError, isFetching, refetch } = useGetMemoriesQuery();
  const [setEnabled] = useSetMemoryEnabledMutation();
  const [deleteAll, { isLoading: clearing }] = useDeleteAllMemoriesMutation();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const toggle = async (enabled: boolean) => {
    try {
      await setEnabled(enabled).unwrap();
      // The chat reads this to decide whether to look for the "Memory updated" marker.
      dispatch(updateUser({ memory_enabled: enabled }));
    } catch (err) {
      dispatch(showToast({ message: failCopy(err, "Couldn't save that setting. Please try again."), type: 'error' }));
    }
  };

  const clear = async () => {
    setConfirmOpen(false);
    try {
      await deleteAll().unwrap();
      dispatch(showToast({ message: 'All memories deleted', type: 'success' }));
    } catch (err) {
      dispatch(showToast({ message: failCopy(err, "Couldn't delete your memories. Please try again."), type: 'error' }));
    }
  };

  let body: React.ReactNode;
  if (isLoading) {
    body = <div className="flex justify-center py-8" role="status" aria-label="Loading memories"><Spinner className="h-6 w-6" /></div>;
  } else if (isError || !data) {
    const offline = isNetworkError(error);
    body = (
      <div role="alert" className="flex flex-wrap items-center gap-3 py-4 text-sm text-gray-300">
        {offline
          ? <WifiOff className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
          : <AlertCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--color-error, #dc2626)' }} aria-hidden="true" />}
        <span className="flex-1">{offline ? OFFLINE : "Couldn't load your memories."}</span>
        <Button type="button" size="sm" variant="secondary" onClick={() => { void refetch(); }}>Try again</Button>
      </div>
    );
  } else {
    const { memories, enabled } = data;
    body = (
      <>
        <ToggleRow
          label="Use memory"
          desc="Save useful facts from your chats and use them in new ones. Off, nothing new is saved and saved memories are not used."
          checked={enabled}
          onChange={(v) => { void toggle(v); }}
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-white">
            Saved memories <span className="font-normal text-gray-500">({memories.length} of {MEMORY_MAX_COUNT})</span>
          </h3>
          {memories.length > 0 && (
            <Button type="button" size="sm" variant="ghost" loading={clearing} onClick={() => setConfirmOpen(true)} className="text-red-400 hover:text-red-300">
              Delete all
            </Button>
          )}
        </div>

        {memories.length === 0 ? (
          <div data-testid="memory-empty" className="mt-3 rounded-lg border border-dashed border-surface-3 px-4 py-6 text-center">
            <Brain className="mx-auto mb-2 h-5 w-5 text-gray-500" aria-hidden="true" />
            <p className="text-sm text-gray-300">No memories yet.</p>
            <p className="mt-1 text-xs text-gray-500">
              {enabled
                ? 'Mention something about yourself in a chat, or say “remember that …”.'
                : 'Turn memory on to let the assistant save facts from your chats.'}
            </p>
          </div>
        ) : (
          <ul className={`mt-1 divide-y divide-surface-3 ${isFetching ? 'opacity-70' : ''}`} aria-label="Saved memories">
            {memories.map((m) => <MemoryRow key={m.id} memory={m} />)}
          </ul>
        )}
      </>
    );
  }

  return (
    <div>
      <h2 className="text-lg font-semibold text-white">Memory</h2>
      <p className="mb-6 text-sm text-gray-400">
        The assistant saves short facts about you from your chats, such as your job or a preference, and uses them in
        later chats. You can also say &ldquo;remember that …&rdquo; or &ldquo;forget that …&rdquo;. Temporary chats are
        never used. Saving a memory costs you no credits; the memories you keep (up to 2,000 characters) are sent
        with each message, which adds a little to what it costs.
      </p>
      <div className="rounded-xl border border-surface-3 bg-surface-1 p-4 sm:p-5">{body}</div>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete all memories?"
        message="Every saved memory is deleted. This can't be undone. Memory stays on unless you turn it off."
        confirmLabel="Delete all"
        destructive
        onConfirm={() => { void clear(); }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
