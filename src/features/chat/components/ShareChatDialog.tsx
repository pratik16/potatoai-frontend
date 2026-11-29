import { useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Link2, RefreshCw } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { showToast } from '../../../app/uiSlice';
import { useCreateShareMutation, useGetChatShareQuery, useRevokeShareMutation } from '../chatApi';
import { apiErrorMessage, asApiError, isNetworkError } from '../../../utils/apiError';
import { timeAgo } from '../../../utils/formatDate';

interface ShareChatDialogProps {
  open:    boolean;
  onClose: () => void;
  chatId:  string;
}

function shareError(err: unknown, fallback: string): string {
  if (isNetworkError(err)) return "You're offline. Reconnect and try again.";
  const code = asApiError(err).data?.code;
  if (code === 'NOT_FOUND') return 'This chat no longer exists.';
  if (code === 'TEMPORARY_CHAT') return "A temporary chat can't be shared.";
  return apiErrorMessage(err, fallback);
}

/**
 * Share a chat as a snapshot link (A16, contract phase3.md §3). The link shows the chat
 * as it was when the link was made or last updated; "Update link" moves that cutoff to
 * now with the same URL. "Stop sharing" turns the link off for everyone who has it.
 */
export function ShareChatDialog({ open, onClose, chatId }: ShareChatDialogProps) {
  const dispatch = useAppDispatch();
  const isOnline = useAppSelector((s) => s.ui.isOnline);
  const { data: share, isLoading, isError, error, isFetching, refetch } =
    useGetChatShareQuery(chatId, { skip: !open, refetchOnMountOrArgChange: true });
  const [createShare, { isLoading: creating }] = useCreateShareMutation();
  const [revokeShare, { isLoading: revoking }] = useRevokeShareMutation();
  const [confirmStop, setConfirmStop] = useState(false);
  const [message, setMessage] = useState('');
  const urlRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (open) { setConfirmStop(false); setMessage(''); } }, [open]);

  const create = async (isUpdate: boolean) => {
    setMessage('');
    try {
      await createShare(chatId).unwrap();
      dispatch(showToast({ message: isUpdate ? 'Link updated to include the latest messages' : 'Link created', type: 'success' }));
    } catch (err) {
      setMessage(shareError(err, isUpdate ? "Couldn't update the link." : "Couldn't create the link."));
    }
  };

  const stop = async () => {
    setMessage('');
    try {
      await revokeShare(chatId).unwrap();
      setConfirmStop(false);
      dispatch(showToast({ message: 'Stopped sharing. The link no longer works.', type: 'success' }));
    } catch (err) {
      setMessage(shareError(err, "Couldn't stop sharing."));
    }
  };

  const copy = async () => {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share.share_url);
      dispatch(showToast({ message: 'Link copied', type: 'success' }));
    } catch {
      // No clipboard permission: select the text so Ctrl/Cmd+C works.
      urlRef.current?.select();
      dispatch(showToast({ message: 'Press Ctrl+C (or Cmd+C) to copy the selected link.', type: 'info' }));
    }
  };

  let body: React.ReactNode;
  if (isLoading) {
    body = <div className="flex items-center gap-2 py-2 text-sm text-gray-400"><Spinner className="h-4 w-4" /> Checking for a link…</div>;
  } else if (isError && share === undefined) {
    body = (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-gray-300">
        {isNetworkError(error) || !isOnline ? "You're offline, so the link can't load." : "Couldn't load this chat's link."}
        <Button type="button" size="sm" variant="secondary" onClick={() => refetch()} loading={isFetching} className="min-h-11 sm:min-h-0">Try again</Button>
      </div>
    );
  } else if (!share) {
    body = (
      <div data-testid="share-none">
        <p className="mb-4 text-sm text-gray-300">
          Anyone with the link can read this chat as it is right now. Messages you send later are not shown until you
          update the link. Attached files show by name only, and nobody can reply or see your account.
        </p>
        <Button type="button" onClick={() => create(false)} loading={creating} disabled={!isOnline} className="min-h-11 w-full sm:min-h-0 sm:w-auto">
          <Link2 className="h-4 w-4" aria-hidden="true" /> Create link
        </Button>
      </div>
    );
  } else {
    const updated = timeAgo(share.updated_at);
    body = (
      <div data-testid="share-active">
        <p className="mb-3 text-sm text-gray-300" data-testid="share-status">
          Shared{updated ? `, last updated ${updated}` : ''}. The link shows messages up to that time.
        </p>
        <label htmlFor="share-url" className="mb-1 block text-xs font-medium text-gray-400">Link</label>
        <div className="mb-4 flex gap-2">
          <input
            ref={urlRef}
            id="share-url"
            readOnly
            value={share.share_url}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 flex-1 rounded-lg border border-surface-3 bg-surface-2 px-3 py-2 font-mono text-xs text-white focus:border-potato-500 focus:outline-none"
          />
          <Button type="button" variant="secondary" onClick={copy} aria-label="Copy link" title="Copy link" className="min-h-11 shrink-0 sm:min-h-0">
            <Copy className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Copy</span>
          </Button>
          <a
            href={share.share_url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open shared link in a new tab"
            title="Open shared link in a new tab"
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg px-3 text-gray-400 hover:bg-surface-2 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 sm:min-h-9"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>

        {confirmStop ? (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/5 p-3">
            <p className="mb-3 text-sm text-gray-300">Stop sharing? Anyone who opens the link will see that it was turned off.</p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmStop(false)} className="min-h-11 sm:min-h-0">Keep sharing</Button>
              <Button type="button" variant="danger" size="sm" onClick={stop} loading={revoking} disabled={!isOnline} className="min-h-11 sm:min-h-0">Stop sharing</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
            <Button type="button" variant="secondary" onClick={() => create(true)} loading={creating} disabled={!isOnline} className="min-h-11 sm:min-h-0">
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Update link
            </Button>
            <Button type="button" variant="ghost" onClick={() => setConfirmStop(true)} disabled={!isOnline} className="min-h-11 text-red-400 hover:text-red-300 sm:min-h-0">
              Stop sharing
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="Share chat" className="max-w-md">
      {body}
      {message && <p role="alert" className="mt-3 text-sm text-red-400" data-testid="share-error">{message}</p>}
      {!isOnline && !isLoading && <p className="mt-3 text-xs text-yellow-500">You&apos;re offline. Reconnect to change sharing.</p>}
    </Modal>
  );
}
