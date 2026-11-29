import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { useVerifyEmailKeyMutation } from '../features/auth/authApi';
import { BrandLogo } from '../components/BrandLogo';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { updateUser } from '../features/auth/authSlice';
import { asApiError } from '../utils/apiError';
import { goToTwoFactorChallenge, isTwoFactorRequired } from '../features/auth/twoFactor';

export default function VerifyPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [searchParams] = useSearchParams();

  const key = searchParams.get('key') ?? '';
  const error = searchParams.get('error');
  // `GET /api/auth/verify` for an account with 2FA on redirects here with the challenge
  // instead of a session (contract phase3.md, Backend notes §1).
  const challengeToken = searchParams.get('two_factor_challenge');

  const [verifyEmailKey, { isLoading }] = useVerifyEmailKeyMutation();
  const [status, setStatus] = useState<{ type: 'idle' | 'success' | 'error'; message?: string }>({ type: 'idle' });

  useEffect(() => {
    if (challengeToken) {
      if (isAuthenticated) navigate('/chat/new', { replace: true });
      else goToTwoFactorChallenge(navigate, { challenge_token: challengeToken, expires_in: 300 }, 'email');
      return;
    }
    if (error) {
      setStatus({ type: 'error', message: error });
      return;
    }
    if (!key) return;

    (async () => {
      setStatus({ type: 'idle' });
      try {
        await verifyEmailKey({ key }).unwrap();
        setStatus({ type: 'success', message: 'Email verified.' });
        // Contract §7: a session that already exists (register signs you in) works as
        // soon as the email is verified, so go straight back to the chat.
        if (isAuthenticated) {
          dispatch(updateUser({ email_verified_at: new Date().toISOString() }));
          navigate('/chat/new', { replace: true });
        } else {
          navigate('/login?verified=1', { replace: true });
        }
      } catch (e: unknown) {
        // The email is verified; 2FA only holds back the session. Signed in already: carry on.
        const { status: httpStatus, data } = asApiError(e);
        if (isTwoFactorRequired(httpStatus, data)) {
          if (isAuthenticated) {
            dispatch(updateUser({ email_verified_at: new Date().toISOString() }));
            navigate('/chat/new', { replace: true });
          } else {
            goToTwoFactorChallenge(navigate, data!, 'email');
          }
          return;
        }
        const anyErr = e as { data?: { detail?: string; message?: string } };
        setStatus({ type: 'error', message: anyErr.data?.detail ?? anyErr.data?.message ?? 'Verification failed.' });
      }
    })();
    // isAuthenticated is read once: verifying must not re-run if it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, key, challengeToken, navigate, verifyEmailKey]);

  return (
    <div className="flex min-h-screen w-full items-center justify-center">
      <div className="w-full max-w-sm px-6 text-center">
        <div className="mb-8 flex justify-center">
          <BrandLogo size="lg" />
        </div>

        <h1 className="mb-2 text-2xl font-bold text-white">Verifying…</h1>

        {(isLoading || (key && status.type === 'idle')) && (
          <div className="mt-6 flex justify-center">
            <Spinner className="h-8 w-8" />
          </div>
        )}

        {status.type === 'success' && <p className="mt-4 text-sm text-green-400">{status.message}</p>}
        {status.type === 'error' && <p className="mt-4 text-sm text-red-400">{status.message}</p>}

        {status.type === 'error' && (
          <div className="mt-6 flex flex-col gap-3">
            <Link to="/verify-email" className="text-sm text-potato-500 hover:text-potato-400">
              Resend verification email
            </Link>
            <Button type="button" size="lg" className="w-full" onClick={() => navigate('/login')}>
              Back to sign in
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

