export function formatCredits(credits: number): string {
  if (credits >= 1000) return `${(credits / 1000).toFixed(1)}k`;
  return credits.toFixed(0);
}

/**
 * The credit balance as people read it: whole credits with a thousands separator
 * ("1,240"). The sidebar, the cost hint and the pill all use this, so they always agree.
 */
export function formatBalance(credits: number | null | undefined): string {
  return Number((credits ?? 0).toFixed(0)).toLocaleString('en-US');
}
