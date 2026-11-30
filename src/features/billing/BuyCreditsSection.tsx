import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock, Info, Loader2, WifiOff, X, Zap } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { showToast } from '../../app/uiSlice';
import { updateUser } from '../auth/authSlice';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Spinner } from '../../components/ui/Spinner';
import { settingsApi } from '../settings/settingsApi';
import { asApiError, isNetworkError, retryAfterSeconds } from '../../utils/apiError';
import type { CreditPack, CreditPurchase } from '../../types/billing.types';
import {
  EXPIRY_COPY, credits, formatDay, formatPrice, goToCheckout,
  useCreatePackCheckoutMutation, useGetExpiringCreditsQuery, useGetPacksQuery, useGetPurchasesQuery,
} from './billingApi';
import { PurchaseHistory } from './PurchaseHistory';

/** Success return: look for the purchase this often, for this long (contract phase4.md §6). */
const POLL_MS = 2_500;
const POLL_FOR_MS = 90_000;
/** Without a session id to match, a paid purchase this recent counts as the one just made. */
// Without a session id to match, a paid purchase this recent counts as the one just made.
const RECENT_MS = 10 * 60_000;

const OFFLINE = "You're offline. Reconnect and try again.";

function checkoutError(err: unknown): string | null {
  if (isNetworkError(err)) return OFFLINE;
  const { data } = asApiError(err);
  switch (data?.code) {
    // baseQuery has already sent the user to verify their email.
    case 'EMAIL_NOT_VERIFIED':  return null;
    case 'PACK_NOT_FOUND':      return 'That pack is no longer on sale. Pick another one.';
    case 'BILLING_UNAVAILABLE': return "Buying credits isn't available right now. Please try again later.";
    case 'RATE_LIMIT_EXCEEDED': {
      const mins = Math.max(1, Math.ceil((retryAfterSeconds(data) ?? 60) / 60));
      return `Too many checkout attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`;
    }
  }
  return data?.message ?? "Couldn't start the payment. Please try again.";
}

const banner = 'mb-4 flex flex-wrap items-start gap-x-3 gap-y-2 rounded-xl border px-4 py-3 text-sm';

function landed(p: CreditPurchase, sessionId: string | null, since: number): boolean {
  if (p.status !== 'paid') return false;
  if (sessionId && p.session_id) return p.session_id === sessionId;
  return new Date(p.created_at).getTime() >= since - RECENT_MS;
}

/**
 * Back from Stripe with `?purchase=success`: the webhook grants the credits, usually
 * within seconds. Poll the purchases and the balance until the purchase shows as paid.
 */
function PurchaseSuccess({ sessionId, onDismiss }: { sessionId: string | null; onDismiss: () => void }) {
  const dispatch = useAppDispatch();
  const [since] = useState(() => Date.now());
  const [timedOut, setTimedOut] = useState(false);
  const [found, setFound] = useState<CreditPurchase | null>(null);
  const balance = useAppSelector((s) => s.auth.user?.credit_balance ?? null);
  const { data: purchases } = useGetPurchasesQuery(undefined, { pollingInterval: found || timedOut ? 0 : POLL_MS });

  useEffect(() => {
    if (found) return;
    const hit = purchases?.find((p) => landed(p, sessionId, since));
    if (!hit) return;
    setFound(hit);
    // The balance the pill and cost hint show.
    dispatch(settingsApi.endpoints.getCredits.initiate(undefined, { subscribe: false, forceRefetch: true }))
      .unwrap()
      .then((c) => dispatch(updateUser({ credit_balance: c.balance })))
      .catch(() => undefined);
    dispatch(settingsApi.util.invalidateTags(['Credits']));
  }, [purchases, found, sessionId, since, dispatch]);

  useEffect(() => {
    if (found) return;
    const t = window.setTimeout(() => setTimedOut(true), POLL_FOR_MS);
    return () => window.clearTimeout(t);
  }, [found]);

  if (found) {
    return (
      <div role="status" data-testid="purchase-success" className={banner}
        style={{ borderColor: 'var(--color-success, #16a34a)', backgroundColor: 'var(--color-success-muted, rgba(22,163,74,0.08))' }}>
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--color-success, #16a34a)' }} aria-hidden="true" />
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-medium text-white">{credits(found.credits)} credits added.</p>
          <p className="mt-0.5 text-xs text-gray-400">
            {balance !== null && <>Your balance is {credits(balance)} credits. </>}
            These credits expire on {formatDay(found.expires_at)}.
          </p>
        </div>
        <DismissButton onClick={onDismiss} />
      </div>
    );
  }

  if (timedOut) {
    return (
      <div role="status" data-testid="purchase-slow" className={`${banner} border-surface-3 bg-surface-1`}>
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-medium text-white">Payment received. Your credits haven&apos;t arrived yet.</p>
          <p className="mt-0.5 text-xs text-gray-400">
            They usually appear within a minute. Reload this page in a little while; if they still aren&apos;t there,
            contact support with the time you paid.
          </p>
        </div>
        <DismissButton onClick={onDismiss} />
      </div>
    );
  }

  return (
    <div role="status" data-testid="purchase-pending" className={`${banner} border-surface-3 bg-surface-1`}>
      <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-fg-secondary motion-reduce:animate-none" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-medium text-white">Payment received. Adding your credits…</p>
        <p className="mt-0.5 text-xs text-gray-400">This usually takes a few seconds.</p>
      </div>
    </div>
  );
}

function DismissButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Dismiss"
      className="shrink-0 rounded p-1 text-gray-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
    >
      <X className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}

/** The confirmation before leaving for Stripe: what is bought, for how much, and the expiry. */
function ConfirmPack({ pack, onClose }: { pack: CreditPack; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const [checkout, { isLoading }] = useCreatePackCheckoutMutation();
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  const go = async () => {
    setError(null);
    try {
      const { checkout_url } = await checkout(pack.code).unwrap();
      setLeaving(true);
      goToCheckout(checkout_url);
    } catch (err) {
      const msg = checkoutError(err);
      if (msg === null) { onClose(); return; }
      if (asApiError(err).data?.code === 'PACK_NOT_FOUND') {
        dispatch(showToast({ message: msg, type: 'error' }));
        onClose();
        return;
      }
      setError(msg);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Buy ${credits(pack.credits)} credits`} className="max-w-md">
      <div data-testid="checkout-confirm" className="space-y-3 text-sm text-gray-300">
        <p>
          <span className="text-2xl font-semibold text-white">{formatPrice(pack.price_cents, pack.currency)}</span>{' '}
          <span className="text-gray-500">{pack.currency}</span>
          <span className="block text-gray-400">for {credits(pack.credits)} credits, paid once. No subscription.</span>
        </p>
        <ul className="list-disc space-y-1 pl-5 text-gray-400">
          <li>{EXPIRY_COPY}.</li>
          <li>Free credits are used first, then purchased credits that expire soonest.</li>
          <li>You pay on Stripe&apos;s checkout page, then come back here.</li>
        </ul>
        {error && <p role="alert" className="text-red-400">{error}</p>}
      </div>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onClose} className="min-h-11 sm:min-h-0">Cancel</Button>
        <Button type="button" onClick={() => { void go(); }} loading={isLoading || leaving} className="min-h-11 sm:min-h-0">
          Continue to payment
        </Button>
      </div>
    </Modal>
  );
}

function PackCards({ onPick }: { onPick: (p: CreditPack) => void }) {
  const isOnline = useAppSelector((s) => s.ui.isOnline);
  const { data: packs, isLoading, isError, error, refetch } = useGetPacksQuery();

  if (isLoading) {
    return <div className="flex justify-center py-6" role="status" aria-label="Loading credit packs"><Spinner className="h-6 w-6" /></div>;
  }
  if (isError || !packs) {
    const offline = isNetworkError(error);
    const unavailable = asApiError(error).data?.code === 'BILLING_UNAVAILABLE';
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-surface-3 bg-surface-1 px-4 py-3 text-sm text-gray-300">
        {offline ? <WifiOff className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" /> : <AlertCircle className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />}
        <span className="flex-1">
          {offline ? OFFLINE : unavailable ? "Buying credits isn't available right now." : "Couldn't load the credit packs."}
        </span>
        <Button type="button" size="sm" variant="secondary" onClick={() => { void refetch(); }}>Try again</Button>
      </div>
    );
  }
  if (packs.length === 0) {
    return <p data-testid="packs-empty" className="rounded-xl border border-dashed border-surface-3 px-4 py-6 text-center text-sm text-gray-400">No credit packs are on sale right now.</p>;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-3" aria-label="Credit packs">
      {packs.map((p) => (
        <li key={p.code} data-testid="pack-card" data-pack={p.code} className="flex flex-col rounded-xl border border-surface-3 bg-surface-1 p-4">
          <p className="flex items-center gap-1.5 text-sm text-gray-400">
            <Zap className="h-3.5 w-3.5 text-yellow-400" aria-hidden="true" />
            {/* The name often just restates the credits ("3,000 credits"): then say "Credit pack". */}
            {p.name && p.name !== `${credits(p.credits)} credits` ? p.name : 'Credit pack'}
          </p>
          <p className="mt-2 text-2xl font-semibold text-white">{credits(p.credits)} <span className="text-sm font-normal text-gray-400">credits</span></p>
          <p className="mt-1 text-sm text-gray-300">{formatPrice(p.price_cents, p.currency)} <span className="text-xs text-gray-500">{p.currency}</span></p>
          <p className="mt-2 flex-1 text-xs text-gray-500">{EXPIRY_COPY}</p>
          <Button
            type="button"
            className="mt-3 w-full min-h-11 sm:min-h-0"
            onClick={() => onPick(p)}
            disabled={!isOnline}
            aria-label={`Buy ${credits(p.credits)} credits for ${formatPrice(p.price_cents, p.currency)}`}
          >
            Buy
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Balance, purchased credits left and the next expiry (§6). */
function BalanceSummary() {
  const balance = useAppSelector((s) => s.auth.user?.credit_balance ?? 0);
  const { data } = useGetExpiringCreditsQuery();
  const nextLot = data?.lots.find((l) => l.expires_at === data.next_expiry_at) ?? null;
  return (
    <dl className="mb-4 grid gap-3 sm:grid-cols-3" data-testid="credit-summary">
      <div className="rounded-xl border border-surface-3 bg-surface-1 p-4">
        <dt className="text-xs text-gray-500">Balance</dt>
        <dd className="mt-1 text-xl font-semibold text-white">{credits(balance)} <span className="text-sm font-normal text-gray-400">credits</span></dd>
      </div>
      <div className="rounded-xl border border-surface-3 bg-surface-1 p-4">
        <dt className="text-xs text-gray-500">Purchased credits left</dt>
        <dd className="mt-1 text-xl font-semibold text-white" data-testid="purchased-remaining">
          {data ? credits(data.purchased_remaining) : '—'}
        </dd>
      </div>
      <div className="rounded-xl border border-surface-3 bg-surface-1 p-4">
        <dt className="text-xs text-gray-500">Next expiry</dt>
        <dd className="mt-1 text-sm font-medium text-white" data-testid="next-expiry">
          {data?.next_expiry_at
            ? <>{formatDay(data.next_expiry_at)}{nextLot && <span className="block text-xs font-normal text-gray-400">{credits(nextLot.credits_remaining)} credits</span>}</>
            : <span className="text-gray-400">No purchased credits</span>}
        </dd>
      </div>
    </dl>
  );
}

/**
 * Usage > Buy credits (F038, contract phase4.md §6): credit packs paid once through
 * Stripe Checkout, the return states, and purchase history. The out-of-credits links
 * in the chat land on /usage, where this is the first section.
 */
export function BuyCreditsSection() {
  const [params, setParams] = useSearchParams();
  const purchase  = params.get('purchase');
  const sessionId = params.get('session_id');
  const [picked, setPicked] = useState<CreditPack | null>(null);
  const ref = useRef<HTMLElement>(null);

  // `/usage#buy-credits` (Settings and the chat's links) scrolls here.
  useEffect(() => {
    if (window.location.hash === '#buy-credits') ref.current?.scrollIntoView({ block: 'start' });
  }, []);

  const clearReturn = () => {
    const next = new URLSearchParams(params);
    next.delete('purchase');
    next.delete('session_id');
    setParams(next, { replace: true });
  };

  return (
    <section ref={ref} id="buy-credits" aria-labelledby="buy-credits-heading" className="scroll-mt-4">
      <h2 id="buy-credits-heading" className="mb-1 text-lg font-semibold text-white">Buy credits</h2>
      <p className="mb-4 text-sm text-gray-400">
        Credit packs are paid once; there is no subscription. Prices are in Australian dollars. Free credits are used
        first, then purchased credits that expire soonest.
      </p>

      {purchase === 'success' && <PurchaseSuccess sessionId={sessionId} onDismiss={clearReturn} />}
      {purchase === 'cancelled' && (
        <div role="status" data-testid="purchase-cancelled" className={`${banner} border-surface-3 bg-surface-1`}>
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
          <p className="min-w-0 flex-1 basis-48 text-gray-300">Checkout cancelled. You weren&apos;t charged.</p>
          <DismissButton onClick={clearReturn} />
        </div>
      )}

      <BalanceSummary />
      <PackCards onPick={setPicked} />
      <PurchaseHistory />

      {picked && <ConfirmPack pack={picked} onClose={() => setPicked(null)} />}
    </section>
  );
}
