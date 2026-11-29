import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Monitor, Smartphone, LogOut } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Spinner } from '../../../../components/ui/Spinner';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { useAppDispatch, useAppSelector } from '../../../../app/hooks';
import { showToast } from '../../../../app/uiSlice';
import { useGetSessionsQuery, useRevokeAllSessionsMutation, useRevokeSessionMutation } from '../../settingsApi';
import { apiErrorMessage, asApiError, isNetworkError } from '../../../../utils/apiError';
import type { ActiveSession } from '../../../../types/auth.types';

const MOBILE = /android|iphone|ipad|mobile|potatochat/i;

function lastActive(s: ActiveSession): string {
  if (!s.last_active_at) return 'Last active: unknown';
  const d = new Date(s.last_active_at);
  return Number.isNaN(d.getTime()) ? 'Last active: unknown' : `Active ${formatDistanceToNow(d, { addSuffix: true })}`;
}

/**
 * Settings > Security > Where you're signed in (A07, contract phase3.md §1). One row per
 * Sanctum token: sign one out, or every one except this browser.
 */
export function SessionsPanel() {
  const dispatch = useAppDispatch();
  const isOnline = useAppSelector((s) => s.ui.isOnline);
  const { data: sessions = [], isLoading, isError, isFetching, refetch } = useGetSessionsQuery();
  const [revoke]    = useRevokeSessionMutation();
  const [revokeAll, { isLoading: revokingAll }] = useRevokeAllSessionsMutation();
  const [pendingId, setPendingId] = useState<ActiveSession['id'] | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  // Current first, then most recently active.
  const sorted = [...sessions].sort((a, b) =>
    Number(b.is_current) - Number(a.is_current)
    || (Date.parse(b.last_active_at ?? '') || 0) - (Date.parse(a.last_active_at ?? '') || 0));
  const others = sorted.filter((s) => !s.is_current).length;

  const signOut = async (s: ActiveSession) => {
    setPendingId(s.id);
    try {
      await revoke(s.id).unwrap();
      dispatch(showToast({ message: `Signed out ${s.device_name}`, type: 'success' }));
    } catch (err) {
      // Already gone (expired, or signed out elsewhere): the refetch shows that.
      if (asApiError(err).data?.code === 'SESSION_NOT_FOUND') refetch();
      else dispatch(showToast({
        message: isNetworkError(err) ? "You're offline. Reconnect and try again." : apiErrorMessage(err, "Couldn't sign that session out."),
        type: 'error',
      }));
    } finally {
      setPendingId(null);
    }
  };

  const signOutOthers = async () => {
    setConfirmAll(false);
    try {
      await revokeAll().unwrap();
      dispatch(showToast({ message: 'Signed out of every other session', type: 'success' }));
    } catch (err) {
      dispatch(showToast({
        message: isNetworkError(err) ? "You're offline. Reconnect and try again." : apiErrorMessage(err, "Couldn't sign the other sessions out."),
        type: 'error',
      }));
    }
  };

  let body: React.ReactNode;
  if (isLoading) {
    body = <div className="flex items-center gap-2 text-sm text-gray-400"><Spinner className="h-4 w-4" /> Loading sessions…</div>;
  } else if (isError && sessions.length === 0) {
    body = (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-gray-300">
        Couldn&apos;t load your sessions.
        <Button type="button" size="sm" variant="secondary" onClick={() => refetch()} loading={isFetching}>Try again</Button>
      </div>
    );
  } else if (sorted.length === 0) {
    body = <p className="text-sm text-gray-400">No sessions to show.</p>;
  } else {
    body = (
      <>
        <ul className="divide-y divide-surface-3" data-testid="sessions-list">
          {sorted.map((s) => {
            const Icon = MOBILE.test(s.device_name) ? Smartphone : Monitor;
            return (
              <li key={s.id} className="flex items-center gap-3 py-3" data-testid="session-row">
                <Icon className="h-5 w-5 shrink-0 text-gray-500" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm text-white">
                    <span className="truncate">{s.device_name}</span>
                    {s.is_current && (
                      <span className="rounded-full bg-potato-500/10 px-2 py-0.5 text-xs text-potato-600">This browser</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-gray-500">
                    {lastActive(s)}{s.ip_address ? ` · ${s.ip_address}` : ''}
                  </p>
                </div>
                {!s.is_current && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => signOut(s)}
                    loading={pendingId === s.id}
                    disabled={!isOnline}
                    aria-label={`Sign out ${s.device_name}`}
                    className="min-h-11 shrink-0 sm:min-h-0"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Sign out</span>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        {others === 0 ? (
          <p className="mt-2 text-sm text-gray-500">You&apos;re not signed in anywhere else.</p>
        ) : (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setConfirmAll(true)}
            loading={revokingAll}
            disabled={!isOnline}
            className="mt-3 min-h-11 sm:min-h-0"
          >
            Sign out of all other sessions
          </Button>
        )}
      </>
    );
  }

  return (
    <section aria-labelledby="sessions-heading" className="rounded-xl border border-surface-3 bg-surface-1 p-4 sm:p-5">
      <h3 id="sessions-heading" className="mb-1 font-medium text-white">Where you&apos;re signed in</h3>
      <p className="mb-3 text-sm text-gray-400">Browsers and apps signed in to your account.</p>
      {body}
      <ConfirmDialog
        open={confirmAll}
        title="Sign out everywhere else?"
        message={`This signs out ${others === 1 ? 'the other session' : `all ${others} other sessions`}. You stay signed in here.`}
        confirmLabel="Sign out others"
        destructive
        onCancel={() => setConfirmAll(false)}
        onConfirm={signOutOthers}
      />
    </section>
  );
}
