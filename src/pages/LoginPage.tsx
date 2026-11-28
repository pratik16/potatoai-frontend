import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Mail, Lock } from 'lucide-react';
import { useLoginMutation } from '../features/auth/authApi';
import { setCredentials } from '../features/auth/authSlice';
import { useAppDispatch } from '../app/hooks';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { SocialAuthButtons } from '../components/auth/SocialAuthButtons';
import { BrandLogo } from '../components/BrandLogo';
import { MODELS } from '../utils/modelConfig';
import { apiErrorMessage, apiFieldErrors, asApiError } from '../utils/apiError';
import { useAuthThrottle } from '../features/auth/useAuthThrottle';
import { ThrottleNotice } from '../features/auth/components/ThrottleNotice';
import { goToVerifyEmail, isEmailNotVerified } from '../features/auth/verification';
import { goToTwoFactorChallenge, isTwoFactorRequired } from '../features/auth/twoFactor';

export default function LoginPage() {
  const dispatch    = useAppDispatch();
  const navigate    = useNavigate();
  const [searchParams] = useSearchParams();
  const sessionExpired = searchParams.get('session_expired') === '1';
  const accountDeleted = searchParams.get('account_deleted') === '1';
  const [login, { isLoading }] = useLoginMutation();

  // There is no "remember me" box; without it the backend issues a 1-day token and
  // returning users land on "session expired". Match Android and Google: 30 days.
  const [form, setForm]   = useState({ email: '', password: '', remember_me: true });
  const [error, setError] = useState(sessionExpired ? 'Your session has expired. Please log in again.' : '');
  // Shown once after Settings > Your data > Delete account (contract phase3.md §2).
  const [notice] = useState(accountDeleted
    ? 'Your account is being deleted. You have been signed out everywhere.'
    : '');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { isThrottled, secondsLeft, catchThrottle } = useAuthThrottle();

  useEffect(() => {
    if (sessionExpired || accountDeleted) {
      navigate('/login', { replace: true });
    }
  }, [navigate, sessionExpired, accountDeleted]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    try {
      const result = await login(form).unwrap();
      dispatch(setCredentials(result));
      navigate('/chat/new');
    } catch (err: unknown) {
      if (catchThrottle(err)) return;

      const anyErr  = asApiError(err);
      const message = apiErrorMessage(err, 'Login failed');

      // Phase 3 §1: 2FA on → no token yet, a challenge to finish on the next screen.
      if (isTwoFactorRequired(anyErr.status, anyErr.data)) {
        goToTwoFactorChallenge(navigate, anyErr.data!, 'password', form.email);
        return;
      }

      // Unchanged by phase0b (contract §2): 403 EMAIL_NOT_VERIFIED → verify screen.
      if (isEmailNotVerified(anyErr.status, anyErr.data)) {
        goToVerifyEmail(navigate, form.email, { replace: true });
        return;
      }

      // 422 now carries a per-field map; anything else leaves it empty and only
      // the flat line below renders.
      setFieldErrors(apiFieldErrors(err));
      setError(message);
    }
  };

  return (
    <div className="flex min-h-screen w-full">
      <Helmet>
        <title>Sign in — PotatoAIHub | PotatoChat</title>
        <meta
          name="description"
          content="Sign in to PotatoAIHub to continue chatting with Claude, GPT, Gemini and more AI models on PotatoChat, your multi-model AI chat workspace."
        />
      </Helmet>
      {/* Form panel */}
      <div className="flex w-full flex-col justify-center px-8 py-12 lg:w-1/2">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8">
            <BrandLogo size="lg" />
          </div>

          <h1 className="mb-1 text-2xl font-bold text-white">Welcome back</h1>
          <p className="mb-8 text-sm text-gray-400">Sign in to your account to continue.</p>

          {notice && (
            <p role="status" data-testid="login-notice" className="mb-6 rounded-lg border border-surface-3 bg-surface-1 px-4 py-3 text-sm text-gray-300">
              {notice}
            </p>
          )}

          <SocialAuthButtons onError={setError} />

          <div className="relative mb-6 flex items-center">
            <div className="flex-1 border-t border-surface-3" />
            <span className="mx-4 text-xs text-gray-500">or sign in with email</span>
            <div className="flex-1 border-t border-surface-3" />
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Input
              id="email"
              type="email"
              label="Email address"
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              leftIcon={<Mail className="h-4 w-4" />}
              error={fieldErrors.email}
              required
            />
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium text-gray-300">Password</label>
                <Link to="/forgot-password" className="text-xs text-potato-500 hover:text-potato-400">Forgot password?</Link>
              </div>
              <Input
                id="password"
                type="password"
                placeholder="••••••••••"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                leftIcon={<Lock className="h-4 w-4" />}
                error={fieldErrors.password}
                required
              />
            </div>

            {isThrottled
              ? <ThrottleNotice key="throttle" secondsLeft={secondsLeft} />
              : error && <p role="alert" className="text-sm text-red-400">{error}</p>}

            <Button type="submit" loading={isLoading} disabled={isThrottled} size="lg" className="w-full">
              Sign in →
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-500">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="text-potato-500 hover:text-potato-400">Create one free</Link>
          </p>
          <p className="mt-3 text-center text-xs text-gray-600">
            <Link to="/privacy" className="hover:text-gray-400">Privacy Policy</Link>
            <span aria-hidden="true"> · </span>
            <Link to="/data" className="hover:text-gray-400">Your data</Link>
          </p>
        </div>
      </div>

      {/* Promo panel */}
      <div className="hidden flex-col justify-center bg-surface-1 px-12 py-12 lg:flex lg:w-1/2">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-surface-3 px-3 py-1 text-xs text-gray-400">
          <span className="h-1.5 w-1.5 rounded-full bg-potato-500" />
          5 AI models, one place
        </div>
        <h2 className="mb-4 text-3xl font-bold text-white leading-tight">
          The smarter way<br />to chat with AI
        </h2>
        <p className="mb-8 text-gray-400">
          Switch between Claude, GPT, Gemini and more — without switching tabs.
        </p>
        <ul className="mb-10 flex flex-col gap-4">
          {[
            ['Multi-model in one interface', 'Change models mid-conversation without losing context or history.'],
            ['Projects & organised history', 'Group chats into projects. Find anything instantly with search.'],
            ['Streamed, fast responses', 'See answers appear in real time. No waiting, no spinners.'],
            ['Private & secure', 'Your chats are never used for training. Encrypted at rest.'],
          ].map(([title, desc]) => (
            <li key={title} className="flex items-start gap-3">
              <span className="mt-0.5 h-5 w-5 shrink-0 rounded bg-surface-3 text-center text-xs leading-5 text-potato-400">✦</span>
              <div>
                <p className="font-medium text-white">{title}</p>
                <p className="text-sm text-gray-400">{desc}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          {MODELS.map((m) => (
            <span key={m.slug} className="rounded-full px-3 py-1 text-xs font-medium" style={{ backgroundColor: m.color + '22', color: m.color }}>
              {m.name.split(' ')[0]}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
