import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useTwoFactorChallengeMutation } from '../features/auth/authApi';
import { setCredentials } from '../features/auth/authSlice';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { BrandLogo } from '../components/BrandLogo';
import { apiErrorMessage, asApiError, isNetworkError } from '../utils/apiError';
import { useAuthThrottle } from '../features/auth/useAuthThrottle';
import { ThrottleNotice } from '../features/auth/components/ThrottleNotice';
import { goToVerifyEmail, isEmailNotVerified } from '../features/auth/verification';
import type { TwoFactorChallengeState } from '../features/auth/twoFactor';

const METHOD_LABEL: Record<TwoFactorChallengeState['method'], string> = {
  password: 'your password',
  google:   'Google',
  github:   'GitHub',
  email:    'the link in your email',
};

/** Digits only, at most 6: authenticator apps show "123 456". */
const cleanCode = (v: string) => v.replace(/\D/g, '').slice(0, 6);

function isChallengeState(v: unknown): v is TwoFactorChallengeState {
  const s = v as Partial<TwoFactorChallengeState> | null;
  return !!s && typeof s.challengeToken === 'string' && typeof s.expiresAt === 'number';
}

/**
 * Second sign-in step for an account with 2FA on (contract phase3.md §1). Every sign-in
 * path (password, Google, GitHub) that gets 403 TWO_FACTOR_REQUIRED lands here with the
 * challenge token in router state. The token is single-use and lives 5 minutes; 5 wrong
 * codes or expiry answer 410 TWO_FACTOR_CHALLENGE_EXPIRED, and the user starts over.
 */
export default function TwoFactorChallengePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const isOnline = useAppSelector((s) => s.ui.isOnline);
  const [submit, { isLoading }] = useTwoFactorChallengeMutation();
  const { isThrottled, secondsLeft, catchThrottle } = useAuthThrottle();

  const challenge = isChallengeState(location.state) ? location.state : null;

  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode]               = useState('');
  const [recoveryCode, setRecovery]   = useState('');
  const [error, setError]             = useState('');
  const [attemptsLeft, setAttempts]   = useState<number | null>(null);
  const [expired, setExpired]         = useState(() => !!challenge && challenge.expiresAt <= Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  // Expire the form on the clock too, so nobody types a code into a dead challenge.
  useEffect(() => {
    if (!challenge || expired) return;
    const ms = challenge.expiresAt - Date.now();
    const t = window.setTimeout(() => setExpired(true), Math.max(0, ms));
    return () => window.clearTimeout(t);
  }, [challenge, expired]);

  useEffect(() => { inputRef.current?.focus(); }, [useRecovery]);

  if (!challenge) return <Navigate to="/login" replace />;

  const value = useRecovery ? recoveryCode.trim() : code;
  const ready = useRecovery ? value.length >= 6 : value.length === 6;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || expired) return;
    setError('');
    try {
      const body = useRecovery
        ? { challenge_token: challenge.challengeToken, recovery_code: value }
        : { challenge_token: challenge.challengeToken, code: value };
      const result = await submit(body).unwrap();
      // The email-verify paths finish with the legacy body: `access_token`, no `token`
      // (contract phase3.md, Backend notes §1).
      dispatch(setCredentials({ ...result, token: result.token ?? result.access_token }));
      navigate('/chat/new', { replace: true });
    } catch (err: unknown) {
      if (catchThrottle(err)) return;
      const { status, data } = asApiError(err);
      switch (data?.code) {
        case 'TWO_FACTOR_CHALLENGE_EXPIRED':
          setExpired(true);
          return;
        case 'TWO_FACTOR_INVALID_CODE':
          setAttempts(typeof data.attempts_left === 'number' ? data.attempts_left : null);
          setError(useRecovery
            ? "That recovery code didn't work. Check it, or use a code from your app."
            : "That code didn't work. Check the time on your phone and try the newest code.");
          if (useRecovery) setRecovery(''); else setCode('');
          inputRef.current?.focus();
          return;
      }
      if (isEmailNotVerified(status, data)) {
        goToVerifyEmail(navigate, challenge.email, { replace: true });
        return;
      }
      setError(isNetworkError(err)
        ? "Couldn't reach the server. Check your connection and try again."
        : apiErrorMessage(err, 'Sign-in failed. Please try again.'));
    }
  };

  return (
    <div className="flex w-full flex-col justify-center px-4 py-12 sm:px-8">
      <Helmet>
        <title>Two-step sign-in — PotatoAIHub</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-8"><BrandLogo size="lg" /></div>

        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-potato-500/10">
          <ShieldCheck className="h-5 w-5 text-potato-600" aria-hidden="true" />
        </div>
        <h1 className="mb-1 text-2xl font-bold text-white">Two-step sign-in</h1>

        {expired ? (
          <div data-testid="two-factor-expired">
            <p role="alert" className="mb-6 text-sm text-gray-400">
              This sign-in took too long or had too many wrong codes. Sign in again to get a new one.
            </p>
            <Link
              to="/login"
              replace
              className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-potato-600 px-6 text-base font-medium text-on-primary hover:bg-potato-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
            >
              Back to sign in
            </Link>
          </div>
        ) : (
          <>
            <p className="mb-6 text-sm text-gray-400">
              You signed in with {METHOD_LABEL[challenge.method]}.{' '}
              {useRecovery
                ? 'Enter one of the recovery codes you saved when you turned on two-step sign-in. Each code works once.'
                : 'Now enter the 6-digit code from your authenticator app.'}
            </p>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              {useRecovery ? (
                <Input
                  key="recovery"
                  ref={inputRef}
                  id="two-factor-recovery"
                  label="Recovery code"
                  autoComplete="one-time-code"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="xxxxx-xxxxx"
                  value={recoveryCode}
                  onChange={(e) => setRecovery(e.target.value)}
                  leftIcon={<KeyRound className="h-4 w-4" />}
                  aria-invalid={!!error || undefined}
                  className="font-mono"
                />
              ) : (
                <Input
                  key="code"
                  ref={inputRef}
                  id="two-factor-code"
                  label="Authentication code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  placeholder="123456"
                  value={code}
                  onChange={(e) => setCode(cleanCode(e.target.value))}
                  aria-invalid={!!error || undefined}
                  className="font-mono text-lg tracking-[0.3em]"
                />
              )}

              {isThrottled
                ? <ThrottleNotice key="throttle" secondsLeft={secondsLeft} />
                : error && (
                  <p role="alert" className="text-sm text-red-400" data-testid="two-factor-error">
                    {error}
                    {attemptsLeft !== null && ` ${attemptsLeft} ${attemptsLeft === 1 ? 'try' : 'tries'} left.`}
                  </p>
                )}
              {!isOnline && (
                <p className="text-sm text-yellow-500">You&apos;re offline. Reconnect to continue.</p>
              )}

              <Button type="submit" size="lg" className="w-full" loading={isLoading} disabled={!ready || isThrottled || !isOnline}>
                Verify
              </Button>
            </form>

            <div className="mt-6 flex flex-col items-center gap-3 text-sm">
              <button
                type="button"
                onClick={() => { setUseRecovery((v) => !v); setError(''); setAttempts(null); }}
                className="min-h-11 rounded text-potato-500 hover:text-potato-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
              >
                {useRecovery ? 'Use a code from your app instead' : 'Use a recovery code instead'}
              </button>
              <Link to="/login" replace className="text-gray-500 hover:text-gray-300">
                Cancel and go back to sign in
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
