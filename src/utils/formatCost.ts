// Display helpers for the composer's cost hint (F024 / U04).

/** "0.4", "2.5", "12": small amounts keep one decimal so a cheap message never reads "About 0". */
export function formatCost(n: number): string {
  if (n >= 10) return Math.round(n).toString();
  if (n <= 0) return '0';
  const one = Math.round(n * 10) / 10;
  return (one === 0 ? 0.1 : one).toString();
}

/** "3:00 pm" today, "Tue 3:00 pm" this week, "24 Nov, 3:00 pm" after that. */
export function formatTopupTime(iso: string, now = new Date()): string | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (at.toDateString() === now.toDateString()) return time;
  const days = (at.getTime() - now.getTime()) / 86_400_000;
  if (days > 0 && days < 6) return `${at.toLocaleDateString([], { weekday: 'short' })} ${time}`;
  return `${at.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
}
