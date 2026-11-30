import { formatCredits } from './formatCredits';

/**
 * U13 (contract phase5.md §1): what a reply cost, for the "412 tokens · 9 credits" line.
 *   null / undefined -> null (an older reply without the field: show tokens only)
 *   0                -> "0 credits" (a free reply: summary card, house-cost turn)
 *   0 < n < 1        -> "<1 credit"
 *   otherwise        -> whole credits, the app's usual formatting ("9 credits", "1.2k credits")
 */
export function formatReplyCost(credits: number | null | undefined): string | null {
  if (credits === null || credits === undefined || !Number.isFinite(credits) || credits < 0) return null;
  if (credits === 0) return '0 credits';
  if (credits < 1) return '<1 credit';
  const whole = Math.round(credits);
  return whole === 1 ? '1 credit' : `${formatCredits(whole)} credits`;
}

/** "412 tokens · 9 credits", "412 tokens", "9 credits", or null when there is nothing to show. */
export function replyUsageLabel(outputTokens: number | null | undefined, credits: number | null | undefined): string | null {
  const parts: string[] = [];
  if ((outputTokens ?? 0) > 0) parts.push(`${outputTokens} tokens`);
  const cost = formatReplyCost(credits);
  if (cost) parts.push(cost);
  return parts.length ? parts.join(' · ') : null;
}
