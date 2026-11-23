import { Link } from 'react-router-dom';
import { useAppSelector } from '../../../app/hooks';
import { PLANS_ENABLED } from '../../../utils/env';
import { formatCredits } from '../../../utils/formatCredits';
import { formatCost, formatTopupTime } from '../../../utils/formatCost';
import type { CostEstimate } from '../../../types/chat.types';

interface CostHintProps {
  id:       string;
  estimate: CostEstimate | null;
  /** Something is typed or attached, so a cost applies. */
  active:   boolean;
}

/**
 * U04: what the message being composed will cost, the balance (the same number the
 * CreditPill shows) and the next free top-up. Falls back to the usual disclaimer when
 * there is nothing to price yet. Not a live region: it changes as you type, and the
 * textarea points at it with aria-describedby instead.
 */
export function CostHint({ id, estimate, active }: CostHintProps) {
  const user = useAppSelector((s) => s.auth.user);
  const unlimited = PLANS_ENABLED && user?.plan !== 'free';

  if (!active || !estimate || unlimited) {
    return (
      <p id={id} className="mt-2 text-center text-xs text-gray-600">
        PotatoChat can make mistakes. Verify important information.
      </p>
    );
  }

  const cost = estimate.is_range && estimate.credits_max > estimate.credits_min
    ? `${formatCost(estimate.credits_min)}–${formatCost(estimate.credits_max)} credits`
    // The API prices a full-length (600-token) reply, the same as its credit gate, so a
    // single number is a ceiling; the real charge follows the reply's length.
    : `Up to about ${formatCost(estimate.credits_max)} credit${formatCost(estimate.credits_max) === '1' ? '' : 's'}`;
  const balance = user?.credit_balance ?? estimate.balance;
  const topupAt = estimate.free_topup ? formatTopupTime(estimate.free_topup.at) : null;

  return (
    <p
      id={id}
      data-testid="cost-hint"
      className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-center text-xs text-gray-500"
    >
      <span data-testid="cost-hint-cost" className="font-medium text-gray-400">{cost}</span>
      <span aria-hidden="true">·</span>
      {/* Same rounding as the CreditPill, so the two always read the same number. */}
      <span data-testid="cost-hint-balance">{balance.toFixed(0)} credits left</span>
      {estimate.free_topup && topupAt && (
        <>
          <span aria-hidden="true">·</span>
          <span data-testid="cost-hint-topup">+{formatCredits(estimate.free_topup.amount)} free at {topupAt}</span>
        </>
      )}
      {estimate.affordable === false && (
        <span data-testid="cost-hint-short" className="basis-full text-red-400">
          Not enough credits for this message.{' '}
          <Link to="/usage" className="underline hover:text-red-300">See when they top up.</Link>
        </span>
      )}
    </p>
  );
}
