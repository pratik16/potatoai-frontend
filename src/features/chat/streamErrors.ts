import { ATTACHMENT_ERROR_COPY } from './attachmentTypes';

// Copy and retry rules for a failed reply, shared by the live stream (useChat) and the
// durable-reply poller (replyPolling). Branch on `code` only; the copy is for display.

// Keys are the SCREAMING_SNAKE_CASE `code` values the API returns: on an HTTP error
// body, on the `error` SSE frame, and as `error_code` on a saved reply that ended in
// an error (F001). See backend/CLAUDE.md §1.
// NOTE: DUPLICATE_MESSAGE_ID and REPLY_IN_PROGRESS are intentionally not here: neither
// is a user-facing failure (see useChat).
export const STREAM_ERRORS: Record<string, string> = {
  RATE_LIMIT_EXCEEDED:   "You've hit the message limit for now.",
  INSUFFICIENT_CREDITS:  "You're out of credits.",
  CONTEXT_TOO_LONG:      'This chat is too long for the selected model.',
  PROVIDER_ERROR:        'AI provider error. Please try again.',
  MODEL_DISABLED:        'This model has been turned off. Pick another model to continue.',
  MODEL_NOT_FOUND:       'That model is no longer available. Pick another model to continue.',
  MODEL_PRICING_MISSING: 'This model is temporarily unavailable. Pick another model or try again later.',
  // Contract phase2.md §1: a reply left 'streaming' for over 10 minutes (the worker died).
  STREAM_INTERRUPTED:    'The reply was interrupted before it finished.',
  // Client-side codes: failures that never reached (or never came back from) the API.
  STREAM_TIMEOUT:        'The response timed out.',
  NETWORK_ERROR:         'Connection lost before the reply finished.',
};

/**
 * Codes whose API `message` is shown as-is (it carries specifics, such as the open-stream
 * limit), with this copy only as the fallback when the body has none.
 */
const SERVER_COPY_FALLBACKS: Record<string, string> = {
  // Contract phase1.md §1 (A04): 429 before the stream, nothing charged.
  STREAM_LIMIT: 'You already have replies generating. Wait for one to finish or stop it.',
  // Phase 4 §3: 422 before the stream; the API names the file.
  ...ATTACHMENT_ERROR_COPY,
};

export function errorCopy(code: string, apiMessage?: string): string {
  if (code in SERVER_COPY_FALLBACKS) return apiMessage || SERVER_COPY_FALLBACKS[code];
  return STREAM_ERRORS[code] ?? apiMessage ?? 'Something went wrong. Please try again.';
}

/**
 * Codes where repeating the same turn can succeed. "Try again" reuses the failed
 * attempt's client_message_id, so the backend resumes the turn (or answers 409
 * DUPLICATE_MESSAGE_ID if it actually landed) instead of saving and billing it twice.
 */
export const RETRYABLE = new Set([
  'PROVIDER_ERROR', 'STREAM_TIMEOUT', 'NETWORK_ERROR', 'STREAM_LIMIT', 'STREAM_INTERRUPTED',
]);

/** A saved (server) message id, as opposed to the optimistic client UUID. */
export const isServerMessageId = (id: string | undefined | null): id is string =>
  !!id && /^[0-9a-f]{24}$/i.test(id);
