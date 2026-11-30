import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { format, formatDistanceToNow, parseISO } from 'date-fns';
import { AlertTriangle, CheckCircle2, RefreshCw, WifiOff, XCircle } from 'lucide-react';
import { clsx } from 'clsx';
import { useAppSelector } from '../app/hooks';
import { useTheme } from '../hooks/useTheme';
import { BrandLogo } from '../components/BrandLogo';
import { Spinner } from '../components/ui/Spinner';
import { Button } from '../components/ui/Button';
import { useStatusReport, type StatusLoadError } from '../features/status/useStatusReport';
import {
  COMPONENT_COPY, INCIDENT_COPY, OVERALL_COPY, averageUptime, formatPct, isServiceStatus, statusColour,
  type ServiceStatus, type StatusDay, type StatusIncident,
} from '../features/status/status';

const DAYS_SHOWN = 90;

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = parseISO(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function StatusIcon({ status, className }: { status: ServiceStatus; className?: string }) {
  const Icon = status === 'operational' ? CheckCircle2 : status === 'degraded' ? AlertTriangle : XCircle;
  return <Icon className={className} style={{ color: statusColour(status) }} aria-hidden="true" />;
}

const LOAD_ERROR_COPY: Record<StatusLoadError, { title: string; body: string }> = {
  failed:  {
    title: "We couldn't load the status",
    body:  "The status page itself isn't answering right now, which can mean part of PotatoChat is having trouble too. Try again in a minute.",
  },
  rate:    { title: 'Too many refreshes', body: 'Wait a minute, then try again.' },
  offline: { title: "You're offline", body: 'Reconnect to the internet to check the status.' },
};

/** The last 90 days as bars, oldest on the left, each with a text alternative. */
function UptimeBars({ days }: { days: StatusDay[] }) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date)).slice(-DAYS_SHOWN);
  const padded: (StatusDay | null)[] = [...Array<null>(Math.max(0, DAYS_SHOWN - sorted.length)).fill(null), ...sorted];
  const avg = averageUptime(sorted);

  return (
    <section aria-labelledby="uptime-heading" className="rounded-xl border border-surface-3 bg-surface-1 p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="uptime-heading" className="text-sm font-semibold text-white">Last 90 days</h2>
        <p className="text-xs text-gray-400" data-testid="uptime-average">
          {avg === null ? 'No uptime data yet' : `${formatPct(avg)} uptime`}
        </p>
      </div>
      <ol aria-label="Uptime per day, oldest first" className="flex h-9 items-stretch gap-px" data-testid="uptime-bars">
        {padded.map((d, i) => {
          const date = d ? parse(d.date) : null;
          const known = d && typeof d.uptime_pct === 'number';
          const label = d && date
            ? `${format(date, 'd MMM yyyy')}: ${known ? `${formatPct(d.uptime_pct as number)} uptime` : 'no data'}${d.status && isServiceStatus(d.status) ? `, ${COMPONENT_COPY[d.status].toLowerCase()}` : ''}`
            : 'No data';
          return (
            <li key={d?.date ?? `pad-${i}`} className="min-w-0 flex-1" title={label}>
              <span className="sr-only">{label}</span>
              <span
                aria-hidden="true"
                data-day-status={d?.status ?? 'none'}
                className={clsx('block h-full rounded-[1px]', !known && 'opacity-40')}
                style={{ backgroundColor: statusColour(known ? d?.status : null) }}
              />
            </li>
          );
        })}
      </ol>
      <div className="mt-2 flex justify-between text-xs text-gray-500" aria-hidden="true">
        <span>90 days ago</span>
        <span>Today</span>
      </div>
      <p className="mt-2 text-xs text-gray-500">
        Uptime is checked every 5 minutes. A slow period counts as half.
      </p>
    </section>
  );
}

function Incident({ incident, names }: { incident: StatusIncident; names: Record<string, string> }) {
  const started  = parse(incident.started_at);
  const resolved = parse(incident.resolved_at);
  const updates  = [...(incident.updates ?? [])].sort((a, b) => b.at.localeCompare(a.at));
  const open = incident.status !== 'resolved';
  return (
    <li className="rounded-xl border border-surface-3 bg-surface-1 p-4" data-testid="incident" data-open={open || undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 break-words font-medium text-white">{incident.title}</h3>
        <span
          className="shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium"
          style={{
            borderColor: open ? statusColour('degraded') : statusColour('operational'),
            color:       open ? statusColour('degraded') : statusColour('operational'),
          }}
        >
          {INCIDENT_COPY[incident.status] ?? incident.status}
        </span>
      </div>
      <p className="mt-1 text-xs text-gray-500">
        {started && <>Started {format(started, 'd MMM, HH:mm')}</>}
        {resolved && <> · Resolved {format(resolved, 'd MMM, HH:mm')}</>}
        {(incident.components?.length ?? 0) > 0 && (
          <> · Affects {incident.components!.map((k) => names[k] ?? k).join(', ')}</>
        )}
      </p>
      {updates.length > 0 && (
        <ol className="mt-3 space-y-2 border-l border-surface-3 pl-3" aria-label="Updates, newest first">
          {updates.map((u, i) => {
            const at = parse(u.at);
            return (
              <li key={`${u.at}-${i}`} className="text-sm">
                {at && <time dateTime={u.at} className="block text-xs text-gray-500">{format(at, 'd MMM, HH:mm')}</time>}
                <p className="whitespace-pre-wrap break-words text-gray-300">{u.text}</p>
              </li>
            );
          })}
        </ol>
      )}
    </li>
  );
}

/**
 * F025 (contract phase5.md §7): public status page. No sign-in. Refreshes every minute
 * while visible. Never shows internals: it renders only what `GET /api/status` gives.
 */
export default function StatusPage() {
  useTheme();
  const signedIn = useAppSelector((s) => s.auth.isAuthenticated);
  const { data, error, loading, fetchedAt, reload } = useStatusReport();

  const overall: ServiceStatus = data && isServiceStatus(data.status) ? data.status : 'operational';
  const updated = parse(data?.updated_at) ?? (fetchedAt ? new Date(fetchedAt) : null);
  const incidents = data?.incidents ?? [];
  const componentNames = Object.fromEntries((data?.components ?? []).map((c) => [c.key, c.name]));

  return (
    <div className="flex min-h-screen flex-col bg-surface-0">
      <Helmet>
        <title>Status — PotatoAIHub | PotatoChat</title>
        <meta name="description" content="Live status of PotatoChat: the website, sign-in, chat replies, image generation and payments." />
      </Helmet>

      <header className="sticky top-0 z-10 border-b border-surface-3 bg-surface-1 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2" aria-label="PotatoAIHub home">
            <BrandLogo size="sm" />
          </Link>
          <Link to={signedIn ? '/chat/new' : '/login'} className="shrink-0 text-sm text-potato-500 hover:text-potato-400">
            {signedIn ? 'Back to chat' : 'Sign in'}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-white">PotatoChat status</h1>

        {!data && loading && !error && (
          <div role="status" aria-label="Loading status" className="flex items-center gap-3 rounded-xl border border-surface-3 bg-surface-1 p-5 text-sm text-gray-400" data-testid="status-loading">
            <Spinner className="h-5 w-5" /> Checking every part of the service…
          </div>
        )}

        {!data && error && (
          <div role="alert" className="rounded-xl border border-surface-3 bg-surface-1 p-5" data-testid="status-error" data-error={error}>
            <div className="flex items-start gap-3">
              {error === 'offline'
                ? <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-gray-500" aria-hidden="true" />
                : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" style={{ color: statusColour('degraded') }} aria-hidden="true" />}
              <div className="min-w-0">
                <h2 className="font-semibold text-white">{LOAD_ERROR_COPY[error].title}</h2>
                <p className="mt-1 text-sm text-gray-400">{LOAD_ERROR_COPY[error].body}</p>
                <Button type="button" variant="secondary" size="md" loading={loading} onClick={() => void reload()} className="mt-4 min-h-11 sm:min-h-0">
                  Try again
                </Button>
              </div>
            </div>
          </div>
        )}

        {data && (
          <>
            <section
              aria-labelledby="overall-heading"
              data-testid="status-overall"
              data-status={overall}
              className="rounded-xl border p-5"
              style={{ borderColor: statusColour(overall), backgroundColor: `color-mix(in srgb, ${statusColour(overall)} 8%, transparent)` }}
            >
              <div className="flex items-start gap-3">
                <StatusIcon status={overall} className="mt-0.5 h-6 w-6 shrink-0" />
                <div className="min-w-0 flex-1">
                  <h2 id="overall-heading" aria-live="polite" className="text-lg font-semibold text-white">{OVERALL_COPY[overall].title}</h2>
                  <p className="mt-0.5 text-sm text-gray-300">{OVERALL_COPY[overall].body}</p>
                  <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                    {updated && <span>Updated {formatDistanceToNow(updated, { addSuffix: true })}</span>}
                    <span aria-hidden="true">·</span>
                    <span>Refreshes every minute</span>
                    <button
                      type="button"
                      onClick={() => void reload()}
                      disabled={loading}
                      aria-label="Refresh status now"
                      className="ml-1 inline-flex items-center gap-1 rounded text-gray-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 disabled:opacity-50 [@media(pointer:coarse)]:min-h-11"
                    >
                      <RefreshCw className={clsx('h-3 w-3', loading && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" /> Refresh
                    </button>
                  </p>
                  {error && (
                    <p role="status" className="mt-2 text-xs text-gray-400" data-testid="status-stale">
                      {error === 'offline' ? "You're offline." : "Couldn't refresh."} Showing the status from{' '}
                      {fetchedAt ? formatDistanceToNow(new Date(fetchedAt), { addSuffix: true }) : 'earlier'}.
                    </p>
                  )}
                </div>
              </div>
            </section>

            <section aria-labelledby="components-heading">
              <h2 id="components-heading" className="mb-2 text-sm font-semibold text-white">Services</h2>
              <ul className="divide-y divide-surface-3 rounded-xl border border-surface-3 bg-surface-1" data-testid="status-components">
                {data.components.map((c) => {
                  const st = isServiceStatus(c.status) ? c.status : 'operational';
                  return (
                    <li key={c.key} className="flex items-center justify-between gap-3 px-4 py-3" data-component={c.key} data-status={st}>
                      <span className="min-w-0 break-words text-sm text-gray-200">{c.name}</span>
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-sm" style={{ color: statusColour(st) }}>
                        <StatusIcon status={st} className="h-4 w-4" />
                        {COMPONENT_COPY[st]}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <UptimeBars days={data.days ?? []} />

            <section aria-labelledby="incidents-heading">
              <h2 id="incidents-heading" className="mb-2 text-sm font-semibold text-white">Incidents, last 14 days</h2>
              {incidents.length === 0 ? (
                <p className="rounded-xl border border-surface-3 bg-surface-1 px-4 py-3 text-sm text-gray-400" data-testid="no-incidents">
                  No incidents in the last 14 days.
                </p>
              ) : (
                <ul className="space-y-3">
                  {incidents.map((inc, i) => <Incident key={inc.id ?? `${inc.started_at}-${i}`} incident={inc} names={componentNames} />)}
                </ul>
              )}
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-surface-3 bg-surface-1 px-6 py-6 text-center text-sm text-gray-500">
        <p className="mb-2">© {new Date().getFullYear()} PotatoAIHub · PotatoChat</p>
        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <Link to="/" className="hover:text-gray-400">Home</Link>
          <span aria-hidden>·</span>
          <Link to="/privacy" className="hover:text-gray-400">Privacy Policy</Link>
        </p>
      </footer>
    </div>
  );
}
