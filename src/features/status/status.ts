/**
 * F025 (contract phase5.md §7): `GET /api/status`, public, no sign-in. Shapes as the
 * contract gives them; the page treats every field defensively so a partial answer still
 * renders what it can.
 */
export type ServiceStatus = 'operational' | 'degraded' | 'outage';
export type IncidentStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved';

export interface StatusComponent { key: string; name: string; status: ServiceStatus }
/** 90 entries, oldest first, ending today (UTC). No samples: `uptime_pct: null, status: 'no_data'`. */
export interface StatusDay { date: string; uptime_pct: number | null; status: ServiceStatus | 'no_data' | null }
export interface IncidentUpdate { at: string; text: string }
export interface StatusIncident {
  id?:         number;
  title:       string;
  /** Component keys it affects (may be empty). */
  components?: string[];
  status:      IncidentStatus;
  started_at:  string;
  resolved_at: string | null;
  updates:     IncidentUpdate[];
}
export interface StatusReport {
  status:     ServiceStatus;
  updated_at: string;
  components: StatusComponent[];
  days:       StatusDay[];
  incidents:  StatusIncident[];
}

export const STATUS_REFRESH_MS = 60_000;

export const OVERALL_COPY: Record<ServiceStatus, { title: string; body: string }> = {
  operational: { title: 'All systems working',          body: 'Everything is running normally.' },
  degraded:    { title: 'Some things are slow or failing', body: 'Part of the service is having trouble. We are on it.' },
  outage:      { title: 'Major outage',                 body: 'Part of the service is down. We are working to bring it back.' },
};

export const COMPONENT_COPY: Record<ServiceStatus, string> = {
  operational: 'Working',
  degraded:    'Degraded',
  outage:      'Down',
};

export const INCIDENT_COPY: Record<IncidentStatus, string> = {
  investigating: 'Investigating',
  identified:    'Cause found',
  monitoring:    'Fix in place, watching',
  resolved:      'Resolved',
};

/** The token colour for a status; null (no data) is neutral. */
export function statusColour(s: ServiceStatus | 'no_data' | null | undefined): string {
  if (s === 'operational') return 'var(--color-success, #059669)';
  if (s === 'degraded')    return 'var(--color-warning, #d97706)';
  if (s === 'outage')      return 'var(--color-error, #d03b3b)';
  return 'var(--color-bg-3, #9ca3af)';
}

export const isServiceStatus = (s: unknown): s is ServiceStatus =>
  s === 'operational' || s === 'degraded' || s === 'outage';

/** Average uptime over the days that have data, or null when none do. */
export function averageUptime(days: StatusDay[]): number | null {
  const known = days.filter((d) => typeof d.uptime_pct === 'number');
  if (known.length === 0) return null;
  return known.reduce((a, d) => a + (d.uptime_pct as number), 0) / known.length;
}

/** "100%", "99.95%", "87.5%": two decimals at most, trailing zeros dropped. */
export function formatPct(n: number): string {
  return `${Number(n.toFixed(2))}%`;
}
