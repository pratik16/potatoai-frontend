import { useState } from 'react';
import { format } from 'date-fns';
import { Download, FileArchive, AlertTriangle } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Spinner } from '../../../../components/ui/Spinner';
import { useAppSelector } from '../../../../app/hooks';
import { useGetExportStatusQuery, useRequestExportMutation } from '../../settingsApi';
import { apiErrorMessage, asApiError, isNetworkError, retryAfterSeconds } from '../../../../utils/apiError';
import { timeAgo } from '../../../../utils/formatDate';

/** Poll while the ZIP is being built: often enough to feel live, cheap for the API. */
const POLL_MS = 4000;

function formatBytes(n: number | null | undefined): string | null {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return null;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

function waitText(seconds: number): string {
  if (seconds >= 3600) {
    const h = Math.ceil(seconds / 3600);
    return `${h} ${h === 1 ? 'hour' : 'hours'}`;
  }
  const m = Math.max(1, Math.ceil(seconds / 60));
  return `${m} ${m === 1 ? 'minute' : 'minutes'}`;
}

const ago = timeAgo;

/**
 * Settings > Your data > Download (A15, contract phase3.md §2). The ZIP is built by a
 * queued job; this polls `GET /user/export/status` while it is queued or running, and
 * the API emails a link back here when it is ready. One export per 24 hours.
 */
export function ExportPanel() {
  const isOnline = useAppSelector((s) => s.ui.isOnline);
  const [pollMs, setPollMs] = useState(0);
  const { data, isLoading, isError, error, isFetching, refetch } = useGetExportStatusQuery(undefined, {
    pollingInterval: pollMs,
    skipPollingIfUnfocused: true,
    refetchOnMountOrArgChange: true,
  });
  const [requestExport, { isLoading: requesting }] = useRequestExportMutation();
  const [message, setMessage] = useState('');

  const status  = data?.status ?? 'none';
  const working = status === 'queued' || status === 'running';
  const wantPoll = working ? POLL_MS : 0;
  // Polling follows the status: start while it is being built, stop once it settles.
  if (wantPoll !== pollMs) setPollMs(wantPoll);

  const request = async () => {
    setMessage('');
    try {
      await requestExport().unwrap();
    } catch (err) {
      const { data: body } = asApiError(err);
      if (body?.code === 'EXPORT_RECENTLY_REQUESTED') {
        const wait = retryAfterSeconds(body);
        setMessage(`You asked for an export in the last 24 hours.${wait ? ` You can ask again in about ${waitText(wait)}.` : ''}`);
        refetch();
        return;
      }
      setMessage(isNetworkError(err) ? "You're offline. Reconnect and try again." : apiErrorMessage(err, "Couldn't start the export. Please try again."));
    }
  };

  let body: React.ReactNode;
  if (isLoading) {
    body = <div className="flex items-center gap-2 text-sm text-gray-400"><Spinner className="h-4 w-4" /> Checking for an earlier export…</div>;
  } else if (isError && !data) {
    body = (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-gray-300">
        {isNetworkError(error) || !isOnline ? "You're offline, so the export status can't load." : "Couldn't check your export."}
        <Button type="button" size="sm" variant="secondary" onClick={() => refetch()} loading={isFetching} className="min-h-11 sm:min-h-0">Try again</Button>
      </div>
    );
  } else if (working) {
    body = (
      <div role="status" className="flex items-start gap-3 text-sm text-gray-300" data-testid="export-working">
        <Spinner className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="text-white">Preparing your export…</p>
          <p className="text-gray-400">
            This can take a few minutes for a large account. You can leave this page: we&apos;ll email you when it&apos;s ready.
            {ago(data!.created_at) && ` Requested ${ago(data!.created_at)}.`}
          </p>
        </div>
      </div>
    );
  } else if (status === 'ready' && (data?.download_path || data?.download_url)) {
    const size = formatBytes(data.size_bytes);
    // Prefer the relative link: same origin whatever host serves the app.
    const href = data.download_path || data.download_url!;
    const expIso = data.download_url_expires_at ?? data.expires_at;
    const exp  = expIso ? new Date(expIso) : null;
    body = (
      <div data-testid="export-ready">
        <p className="mb-1 flex items-center gap-2 text-sm text-white">
          <FileArchive className="h-4 w-4 text-green-500" aria-hidden="true" /> Your export is ready
        </p>
        <p className="mb-3 text-sm text-gray-400">
          {ago(data.created_at) && `Requested ${ago(data.created_at)}. `}
          {exp && !Number.isNaN(exp.getTime()) && `The download link works until ${format(exp, 'd MMM, HH:mm')}.`}
        </p>
        <a
          href={href}
          download
          rel="noopener"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-potato-600 px-4 text-sm font-medium text-on-primary hover:bg-potato-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 sm:min-h-9"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Download ZIP{size ? ` (${size})` : ''}
        </a>
      </div>
    );
  } else {
    const failed = status === 'failed';
    body = (
      <div>
        {failed && (
          <p role="alert" className="mb-3 flex items-center gap-2 text-sm text-red-400" data-testid="export-failed">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" /> Your last export failed. Please try again.
          </p>
        )}
        <p className="mb-3 text-sm text-gray-400">
          Get a ZIP file with everything in your account: chats, projects, files, generated images, saved prompts,
          credits and usage. It&apos;s built in the background and we email you when it&apos;s ready.
        </p>
        <Button type="button" onClick={request} loading={requesting} disabled={!isOnline} className="min-h-11 sm:min-h-0">
          <Download className="h-4 w-4" aria-hidden="true" /> {failed ? 'Try the export again' : 'Request export'}
        </Button>
      </div>
    );
  }

  return (
    <section aria-labelledby="export-heading" className="rounded-xl border border-surface-3 bg-surface-1 p-4 sm:p-5" data-testid="export-panel" data-status={status}>
      <h3 id="export-heading" className="mb-3 font-medium text-white">Download your data</h3>
      {body}
      {message && <p role="alert" className="mt-3 text-sm text-yellow-500" data-testid="export-message">{message}</p>}
      {!isOnline && !isLoading && <p className="mt-3 text-xs text-yellow-500">You&apos;re offline. Reconnect to request or download an export.</p>}
    </section>
  );
}
