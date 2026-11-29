import type { NavigateFunction } from 'react-router-dom';
import type { ApiErrorBody } from '../../utils/apiError';

/** Which sign-in started the challenge; only changes the copy on the challenge screen. */
export type ChallengeMethod = 'password' | 'google' | 'github' | 'email';

/** Router state for `/login/two-factor`. */
export interface TwoFactorChallengeState {
  challengeToken: string;
  /** Epoch ms after which the server answers 410 TWO_FACTOR_CHALLENGE_EXPIRED. */
  expiresAt:      number;
  method:         ChallengeMethod;
  /** Password sign-in only: for the verify-email route if the account turns out unverified. */
  email?:         string;
}

export const TWO_FACTOR_ROUTE = '/login/two-factor';

/** 403 TWO_FACTOR_REQUIRED with a usable token (contract phase3.md §1). Branch on this, never on copy. */
export function isTwoFactorRequired(status: number | undefined | null, data: ApiErrorBody | null | undefined): boolean {
  return status === 403 && data?.code === 'TWO_FACTOR_REQUIRED' && typeof data.challenge_token === 'string';
}

/**
 * Sends the user to the challenge step. The token rides in router state (kept by the
 * browser across a reload of that history entry), never in the URL or storage: it is
 * single-use and only lives 5 minutes.
 */
export function goToTwoFactorChallenge(
  navigate: NavigateFunction,
  data: ApiErrorBody,
  method: ChallengeMethod,
  email?: string,
): void {
  const expiresIn = typeof data.expires_in === 'number' && data.expires_in > 0 ? data.expires_in : 300;
  const state: TwoFactorChallengeState = {
    challengeToken: data.challenge_token!,
    expiresAt:      Date.now() + expiresIn * 1000,
    method,
    email,
  };
  // Callback pages (GitHub, the email link) are spent: Back should not return to them.
  navigate(TWO_FACTOR_ROUTE, { state, replace: method === 'github' || method === 'email' });
}
