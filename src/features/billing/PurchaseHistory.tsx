import { clsx } from 'clsx';
import { AlertCircle, WifiOff } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Spinner } from '../../components/ui/Spinner';
import { isNetworkError } from '../../utils/apiError';
import type { CreditPurchase } from '../../types/billing.types';
import { credits, formatDay, formatPrice, useGetPurchasesQuery } from './billingApi';

const STATUS: Record<string, { label: string; tone: string }> = {
  paid:               { label: 'Paid',            tone: 'text-green-400' },
  partially_refunded: { label: 'Partly refunded', tone: 'text-yellow-400' },
  refunded:           { label: 'Refunded',        tone: 'text-gray-400' },
  expired:            { label: 'Expired',         tone: 'text-gray-400' },
};

/** A lot still holding credits that can be spent: paid, or paid and partly refunded. */
const live = (p: CreditPurchase) => p.status === 'paid' || p.status === 'partially_refunded';

function statusOf(p: CreditPurchase) {
  return STATUS[p.status] ?? { label: p.status, tone: 'text-gray-400' };
}

/** A lot's remaining credits only mean something while it is live (not expired or fully refunded). */
function remaining(p: CreditPurchase): string {
  if (!live(p)) return '—';
  return credits(p.credits_remaining ?? 0);
}

/**
 * Purchase history (contract phase4.md §6): each purchase is a lot with its remaining
 * credits and expiry date. A table from `sm` up; stacked cards on a phone (375px).
 */
export function PurchaseHistory() {
  const { data, isLoading, isError, error, refetch } = useGetPurchasesQuery();

  let body: React.ReactNode;
  if (isLoading) {
    body = <div className="flex justify-center py-6" role="status" aria-label="Loading purchases"><Spinner className="h-5 w-5" /></div>;
  } else if (isError || !data) {
    const offline = isNetworkError(error);
    body = (
      <div role="alert" className="flex flex-wrap items-center gap-3 py-3 text-sm text-gray-300">
        {offline ? <WifiOff className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" /> : <AlertCircle className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />}
        <span className="flex-1">{offline ? "You're offline. Reconnect to see your purchases." : "Couldn't load your purchases."}</span>
        <Button type="button" size="sm" variant="secondary" onClick={() => { void refetch(); }}>Try again</Button>
      </div>
    );
  } else if (data.length === 0) {
    body = <p data-testid="purchases-empty" className="py-3 text-sm text-gray-400">No purchases yet.</p>;
  } else {
    body = (
      <>
        <table className="hidden w-full text-left text-sm sm:table" data-testid="purchases-table">
          <thead className="text-xs text-gray-500">
            <tr>
              <th scope="col" className="py-2 font-medium">Date</th>
              <th scope="col" className="py-2 font-medium">Pack</th>
              <th scope="col" className="py-2 text-right font-medium">Credits</th>
              <th scope="col" className="py-2 text-right font-medium">Amount</th>
              <th scope="col" className="py-2 font-medium pl-4">Status</th>
              <th scope="col" className="py-2 text-right font-medium">Left</th>
              <th scope="col" className="py-2 pl-4 font-medium">Expires</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-3">
            {data.map((p, i) => {
              const s = statusOf(p);
              return (
                <tr key={p.id ?? `${p.created_at}-${i}`} data-testid="purchase-row">
                  <td className="py-2 text-gray-300">{formatDay(p.created_at)}</td>
                  <td className="py-2 text-gray-300">{p.pack_name ?? p.pack_code}</td>
                  <td className="py-2 text-right text-white">{credits(p.credits)}</td>
                  <td className="py-2 text-right text-gray-300">{formatPrice(p.amount_cents, p.currency)}</td>
                  <td className={clsx('py-2 pl-4', s.tone)}>{s.label}</td>
                  <td className="py-2 text-right text-white">{remaining(p)}</td>
                  <td className="py-2 pl-4 text-gray-300">{live(p) ? formatDay(p.expires_at) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <ul className="divide-y divide-surface-3 sm:hidden" aria-label="Purchases">
          {data.map((p, i) => {
            const s = statusOf(p);
            return (
              <li key={p.id ?? `${p.created_at}-${i}`} className="py-3 text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-white">{credits(p.credits)} credits</span>
                  <span className="text-gray-300">{formatPrice(p.amount_cents, p.currency)}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-gray-500">
                  <span>{formatDay(p.created_at)}</span>
                  <span className={s.tone}>{s.label}</span>
                  {live(p) && <span>{remaining(p)} left · expires {formatDay(p.expires_at)}</span>}
                </div>
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  return (
    <div className="mt-4 rounded-xl border border-surface-3 bg-surface-1 p-4 sm:p-5">
      <h3 className="mb-1 font-medium text-white">Purchase history</h3>
      {body}
    </div>
  );
}
