import { Link } from 'react-router-dom';
import { useAppSelector } from '../../../app/hooks';
import { formatBalance, formatCredits } from '../../../utils/formatCredits';
import { formatCost, formatTopupTime } from '../../../utils/formatCost';
import type { CostEstimate } from '../../../types/chat.types';

interface CostHintProps {
  id:       string;
  estimate: CostEstimate;
}

/**
 * U04: what the message being composed will cost, the balance (the same number the
 * sidebar shows) and the next free top-up. Phase 6: it sits inside the composer row
 * (contract phase6.md §2), and only while something is typed or attached. Not a live
 * region: it changes as you type, and the textarea points at it with aria-describedby.
 */
export function CostHint({ id, estimate }: CostHintProps) {
  const user = useAppSelector((s) => s.auth.user);

  const cost = estimate.is_range && estimate.credits_max > estimate.credits_min
    ? `About ${formatCost(estimate.credits_min)}–${formatCost(estimate.credits_max)} credits`
    // The API prices a full-length (600-token) reply, the same as its credit gate, so a
    // single number is a ceiling; the real charge follows the reply's length.
    : `Up to about ${formatCost(estimate.credits_max)} credit${formatCost(estimate.credits_max) === '1' ? '' : 's'}`;
  const balance = user?.credit_balance ?? estimate.balance;
  const topupAt = estimate.free_topup ? formatTopupTime(estimate.free_topup.at) : null;

  return (
    <p
      id={id}
      data-testid="cost-hint"
      className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 py-1 text-xs text-fg-muted"
    >
      <span data-testid="cost-hint-cost" className="text-fg-secondary">{cost}</span>
      <span aria-hidden="true">·</span>
      {/* Same formatting as the sidebar's credits row, so the two always read the same number. */}
      <span data-testid="cost-hint-balance">{formatBalance(balance)} credits left</span>
      {estimate.free_topup && topupAt && (
        <>
          <span aria-hidden="true">·</span>
          <span data-testid="cost-hint-topup">+{formatCredits(estimate.free_topup.amount)} free at {topupAt}</span>
        </>
      )}
      {estimate.affordable === false && (
        <span data-testid="cost-hint-short" className="basis-full text-red-400">
          Not enough credits for this message.{' '}
          <Link to="/usage" className="underline hover:text-red-300">Buy credits</Link> or wait for the free top-up.
        </span>
      )}
    </p>
  );
}
