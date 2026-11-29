/** A credit pack for sale (contract phase4.md §6). Prices are in the smallest unit (cents). */
export interface CreditPack {
  code:        string;
  name:        string;
  credits:     number;
  price_cents: number;
  /** ISO 4217, e.g. "AUD". */
  currency:    string;
}

export type PurchaseStatus = 'pending' | 'paid' | 'refunded' | 'failed' | 'expired' | string;

/** One row of `GET /api/billing/purchases`. Each paid purchase is a lot that expires 12 months after payment. */
export interface CreditPurchase {
  id?:               string | number;
  created_at:        string;
  pack_code:         string;
  pack_name?:        string | null;
  credits:           number;
  amount_cents:      number;
  currency:          string;
  status:            PurchaseStatus;
  credits_remaining: number | null;
  expires_at:        string | null;
  /** The Stripe Checkout Session id, when the API includes it: matches the success return. */
  session_id?:       string | null;
}

/** Purchased credits still usable, and when the next lot runs out (§6). */
export interface ExpiringCredits {
  purchased_remaining: number;
  lots:                { credits_remaining: number; expires_at: string }[];
  next_expiry_at:      string | null;
}
