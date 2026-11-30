import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiErrorBody } from '../../utils/apiError';
import { STATUS_REFRESH_MS, type StatusReport } from './status';

export type StatusLoadError = 'offline' | 'rate' | 'failed';

interface State {
  data:      StatusReport | null;
  error:     StatusLoadError | null;
  loading:   boolean;
  /** When `data` was fetched (client clock). */
  fetchedAt: number | null;
}

/**
 * Loads `GET /api/status` (a public endpoint, so a plain fetch with no token) and refreshes
 * it every 60s while the tab is visible, on coming back to the tab, and on reconnecting.
 * A failed refresh keeps the last good report and says so.
 */
export function useStatusReport() {
  const [state, setState] = useState<State>({ data: null, error: null, loading: true, fetchedAt: null });
  const inFlight = useRef<AbortController | null>(null);
  const fetchedAt = useRef<number>(0);

  const load = useCallback(async () => {
    inFlight.current?.abort();
    // No connection: say so at once instead of waiting for the request to fail.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState((s) => ({ ...s, error: 'offline', loading: false }));
      return;
    }
    const ctl = new AbortController();
    inFlight.current = ctl;
    setState((s) => ({ ...s, loading: true }));
    try {
      const res = await fetch('/api/status', { headers: { Accept: 'application/json' }, signal: ctl.signal });
      const body = await res.json().catch(() => null) as (StatusReport & ApiErrorBody) | null;
      if (res.ok && body && Array.isArray(body.components)) {
        fetchedAt.current = Date.now();
        setState({ data: body, error: null, loading: false, fetchedAt: fetchedAt.current });
        return;
      }
      const error: StatusLoadError = body?.code === 'RATE_LIMIT_EXCEEDED' ? 'rate' : 'failed';
      setState((s) => ({ ...s, error, loading: false }));
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return;
      setState((s) => ({ ...s, error: navigator.onLine ? 'failed' : 'offline', loading: false }));
    }
  }, []);

  useEffect(() => {
    void load();
    const visible = () => document.visibilityState === 'visible';
    const tick = window.setInterval(() => { if (visible()) void load(); }, STATUS_REFRESH_MS);
    const onVisible = () => {
      if (visible() && Date.now() - fetchedAt.current >= STATUS_REFRESH_MS) void load();
    };
    const onOnline  = () => { void load(); };
    const onOffline = () => setState((s) => ({ ...s, error: 'offline' }));
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      inFlight.current?.abort();
    };
  }, [load]);

  return { ...state, reload: load };
}
