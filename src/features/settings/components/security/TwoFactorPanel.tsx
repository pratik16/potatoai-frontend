import { useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Copy, ShieldCheck, ShieldOff, AlertTriangle } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Modal } from '../../../../components/ui/Modal';
import { Spinner } from '../../../../components/ui/Spinner';
import { QrCode } from '../../../../components/ui/QrCode';
import { useAppDispatch, useAppSelector } from '../../../../app/hooks';
import { showToast } from '../../../../app/uiSlice';
import { updateUser } from '../../../auth/authSlice';
import {
  useDisable2FAMutation, useEnable2FAMutation, useGetSettingsQuery,
  useRegenerateRecoveryCodesMutation, useVerify2FAMutation,
} from '../../settingsApi';
import { apiErrorMessage, asApiError, isNetworkError } from '../../../../utils/apiError';
import type { TwoFactorProof, TwoFactorSetup } from '../../../../types/auth.types';
import { CodeInput } from './CodeInput';
import { codeReady } from './codeReady';
import { RecoveryCodes } from './RecoveryCodes';

const OFFLINE = "You're offline. Reconnect and try again.";
const LOW_CODES = 3;

/** "ABCD EFGH IJKL …": easier to type into an app by hand. */
const groupSecret = (s: string) => s.replace(/\s+/g, '').match(/.{1,4}/g)?.join(' ') ?? s;

function failure(err: unknown, fallback: string): string {
  return isNetworkError(err) ? OFFLINE : apiErrorMessage(err, fallback);
}

/**
 * Settings > Security > Two-step sign-in (contract phase3.md §1): set up with a QR drawn
 * here from `otpauth_uri`, confirm with a code, save the recovery codes, then later get
 * new codes or turn it off. Every branch is on the API `code`.
 */
export function TwoFactorPanel() {
  const dispatch = useAppDispatch();
  const isOnline = useAppSelector((s) => s.ui.isOnline);
  const { data: settings, isLoading, isError, isFetching, refetch } = useGetSettingsQuery();
  const enabled   = settings?.two_factor_enabled === true;
  const codesLeft = settings?.two_factor_recovery_codes_left;

  const [enable,     { isLoading: enabling }]     = useEnable2FAMutation();
  const [verify,     { isLoading: verifying }]    = useVerify2FAMutation();
  const [setup, setSetup]             = useState<TwoFactorSetup | null>(null);
  const [setupCode, setSetupCode]     = useState('');
  const [setupError, setSetupError]   = useState('');
  const [startError, setStartError]   = useState('');
  const [newCodes, setNewCodes]       = useState<string[] | null>(null);
  const [regenOpen, setRegenOpen]     = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const setupCodeRef = useRef<HTMLInputElement>(null);

  // Keep the stored auth user's flag in step with the server, for anything that reads it.
  useEffect(() => {
    if (settings) dispatch(updateUser({ two_factor_enabled: settings.two_factor_enabled }));
  }, [settings, dispatch]);

  useEffect(() => { if (setup) setupCodeRef.current?.focus(); }, [setup]);

  const start = async () => {
    setStartError('');
    try {
      const res = await enable().unwrap();
      setSetup(res);
      setSetupCode('');
      setSetupError('');
    } catch (err) {
      if (asApiError(err).data?.code === 'TWO_FACTOR_ALREADY_ENABLED') {
        refetch();
        dispatch(showToast({ message: 'Two-step sign-in is already on.', type: 'info' }));
        return;
      }
      setStartError(failure(err, "Couldn't start setup. Please try again."));
    }
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeReady('totp', setupCode)) return;
    setSetupError('');
    try {
      const res = await verify({ code: setupCode }).unwrap();
      setSetup(null);
      setNewCodes(res.recovery_codes ?? []);
      dispatch(showToast({ message: 'Two-step sign-in is on', type: 'success' }));
    } catch (err) {
      const code = asApiError(err).data?.code;
      if (code === 'TWO_FACTOR_INVALID_CODE') {
        setSetupError("That code didn't match. Enter the newest code your app shows.");
        setSetupCode('');
        setupCodeRef.current?.focus();
        return;
      }
      if (code === 'TWO_FACTOR_NOT_PENDING') {
        setSetup(null);
        setStartError('That setup is no longer pending. Start again to get a new QR code.');
        refetch();
        return;
      }
      setSetupError(failure(err, "Couldn't confirm the code. Please try again."));
    }
  };

  const copySecret = async () => {
    if (!setup) return;
    try {
      await navigator.clipboard.writeText(setup.secret);
      dispatch(showToast({ message: 'Setup key copied', type: 'success' }));
    } catch {
      dispatch(showToast({ message: "Couldn't copy. Select the key and copy it instead.", type: 'error' }));
    }
  };

  let body: React.ReactNode;
  if (isLoading) {
    body = <div className="flex items-center gap-2 text-sm text-gray-400"><Spinner className="h-4 w-4" /> Loading…</div>;
  } else if (isError && !settings) {
    body = (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-gray-300">
        Couldn&apos;t load your security settings.
        <Button type="button" size="sm" variant="secondary" onClick={() => refetch()} loading={isFetching}>Try again</Button>
      </div>
    );
  } else if (newCodes) {
    body = <RecoveryCodes codes={newCodes} onDone={() => setNewCodes(null)} />;
  } else if (setup) {
    body = (
      <form onSubmit={confirm} data-testid="two-factor-setup">
        <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-gray-300">
          <li>Open an authenticator app (Google Authenticator, 1Password, Authy or similar).</li>
          <li>Scan this QR code, or type the setup key in by hand.</li>
          <li>Enter the 6-digit code the app shows.</li>
        </ol>
        <div className="mb-4 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <div className="rounded-lg bg-white p-2 shadow-sm">
            <QrCode value={setup.otpauth_uri} label="QR code to add PotatoAIHub to your authenticator app" size={176} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="mb-1 text-xs font-medium text-gray-400" id="two-factor-secret-label">Setup key</p>
            <p aria-labelledby="two-factor-secret-label" data-testid="two-factor-secret" className="mb-2 break-all font-mono text-sm text-white select-all">
              {groupSecret(setup.secret)}
            </p>
            <Button type="button" size="sm" variant="secondary" onClick={copySecret} className="min-h-11 sm:min-h-0">
              <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy key
            </Button>
          </div>
        </div>
        <div className="max-w-xs">
          <CodeInput ref={setupCodeRef} id="two-factor-setup-code" label="6-digit code" value={setupCode} onChange={setSetupCode} error={setupError} />
        </div>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="ghost" onClick={() => setSetup(null)} className="min-h-11 sm:min-h-0">Cancel</Button>
          <Button type="submit" loading={verifying} disabled={!codeReady('totp', setupCode) || !isOnline} className="min-h-11 sm:min-h-0">
            Turn on
          </Button>
        </div>
      </form>
    );
  } else if (enabled) {
    const low = typeof codesLeft === 'number' && codesLeft <= LOW_CODES;
    body = (
      <div>
        <p className="mb-1 flex items-center gap-2 text-sm text-white">
          <ShieldCheck className="h-4 w-4 text-green-500" aria-hidden="true" />
          <span data-testid="two-factor-status">On</span>
        </p>
        <p className="mb-4 text-sm text-gray-400">
          Signing in with a password, Google or GitHub also asks for a code from your authenticator app.
        </p>
        {typeof codesLeft === 'number' && (
          <p
            data-testid="recovery-codes-left"
            className={clsx('mb-4 flex items-center gap-2 text-sm', low ? 'text-yellow-500' : 'text-gray-400')}
          >
            {low && <AlertTriangle className="h-4 w-4" aria-hidden="true" />}
            {codesLeft === 1 ? '1 recovery code left.' : `${codesLeft} recovery codes left.`}
            {low && ' Get new ones so you are not locked out.'}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="button" variant="secondary" onClick={() => setRegenOpen(true)} disabled={!isOnline} className="min-h-11 sm:min-h-0">
            Get new recovery codes
          </Button>
          <Button type="button" variant="ghost" onClick={() => setDisableOpen(true)} disabled={!isOnline} className="min-h-11 text-red-400 hover:text-red-300 sm:min-h-0">
            <ShieldOff className="h-4 w-4" aria-hidden="true" /> Turn off
          </Button>
        </div>
      </div>
    );
  } else {
    body = (
      <div>
        <p className="mb-1 text-sm text-white" data-testid="two-factor-status">Off</p>
        <p className="mb-4 text-sm text-gray-400">
          Add a second step to sign-in: after your password, Google or GitHub, enter a code from an authenticator app on your phone.
        </p>
        {startError && <p role="alert" className="mb-3 text-sm text-red-400">{startError}</p>}
        <Button type="button" onClick={start} loading={enabling} disabled={!isOnline} className="min-h-11 sm:min-h-0">
          Set up two-step sign-in
        </Button>
      </div>
    );
  }

  return (
    <section aria-labelledby="two-factor-heading" className="rounded-xl border border-surface-3 bg-surface-1 p-4 sm:p-5">
      <h3 id="two-factor-heading" className="mb-3 font-medium text-white">Two-step sign-in</h3>
      {body}
      {!isOnline && (setup || !enabled) && !isLoading && (
        <p className="mt-3 text-xs text-yellow-500">{OFFLINE}</p>
      )}

      <RegenerateCodesDialog
        open={regenOpen}
        onClose={() => setRegenOpen(false)}
        onNotEnabled={() => { setRegenOpen(false); refetch(); }}
        onCodes={(codes) => { setRegenOpen(false); setNewCodes(codes); }}
      />
      <DisableDialog open={disableOpen} onClose={() => setDisableOpen(false)} />
    </section>
  );
}

function RegenerateCodesDialog({ open, onClose, onCodes, onNotEnabled }: {
  open: boolean; onClose: () => void; onCodes: (c: string[]) => void; onNotEnabled: () => void;
}) {
  const dispatch = useAppDispatch();
  const [regenerate, { isLoading }] = useRegenerateRecoveryCodesMutation();
  const [code, setCode]   = useState('');
  const [error, setError] = useState('');

  useEffect(() => { if (open) { setCode(''); setError(''); } }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeReady('totp', code)) return;
    setError('');
    try {
      const res = await regenerate({ code }).unwrap();
      onCodes(res.recovery_codes ?? []);
    } catch (err) {
      const code = asApiError(err).data?.code;
      if (code === 'TWO_FACTOR_INVALID_CODE') {
        setError("That code didn't match. Enter the newest code your app shows.");
        setCode('');
        return;
      }
      // Turned off elsewhere meanwhile: there are no codes to replace.
      if (code === 'TWO_FACTOR_NOT_ENABLED') {
        dispatch(showToast({ message: 'Two-step sign-in is off, so there are no recovery codes.', type: 'info' }));
        onNotEnabled();
        return;
      }
      setError(failure(err, "Couldn't create new codes. Please try again."));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Get new recovery codes" className="max-w-md">
      <form onSubmit={submit}>
        <p className="mb-4 text-sm text-gray-300">
          Your old recovery codes stop working as soon as the new ones are made. Enter a code from your authenticator app to continue.
        </p>
        <CodeInput id="regen-code" label="6-digit code" value={code} onChange={setCode} error={error} />
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} className="min-h-11 sm:min-h-0">Cancel</Button>
          <Button type="submit" loading={isLoading} disabled={!codeReady('totp', code)} className="min-h-11 sm:min-h-0">Get new codes</Button>
        </div>
      </form>
    </Modal>
  );
}

type ProofKind = 'totp' | 'recovery' | 'password';
const PROOF_LABEL: Record<ProofKind, string> = {
  totp:     'App code',
  recovery: 'Recovery code',
  password: 'Password',
};

function DisableDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const [disable, { isLoading }] = useDisable2FAMutation();
  const [kind, setKind]   = useState<ProofKind>('totp');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { if (open) { setKind('totp'); setValue(''); setError(''); } }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeReady(kind, value)) return;
    setError('');
    const proof: TwoFactorProof =
      kind === 'totp' ? { code: value } : kind === 'recovery' ? { recovery_code: value.trim() } : { password: value };
    try {
      await disable(proof).unwrap();
      dispatch(showToast({ message: 'Two-step sign-in is off', type: 'success' }));
      onClose();
    } catch (err) {
      const code = asApiError(err).data?.code;
      if (code === 'TWO_FACTOR_INVALID_CODE') {
        setError(kind === 'recovery' ? "That recovery code didn't work." : "That code didn't match. Enter the newest code your app shows.");
        return;
      }
      if (code === 'INVALID_PASSWORD') {
        setError("That password isn't right.");
        return;
      }
      setError(failure(err, "Couldn't turn off two-step sign-in. Please try again."));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Turn off two-step sign-in?" className="max-w-md">
      <form onSubmit={submit}>
        <p className="mb-4 text-sm text-gray-300">
          Signing in will only need your password, Google or GitHub again. Confirm it&apos;s you with one of these:
        </p>
        <div role="radiogroup" aria-label="How to confirm" className="mb-4 flex flex-wrap gap-2">
          {(Object.keys(PROOF_LABEL) as ProofKind[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => { setKind(k); setValue(''); setError(''); }}
              className={clsx(
                'min-h-11 rounded-lg border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 sm:min-h-9',
                kind === k ? 'border-potato-500 bg-potato-500/10 text-white' : 'border-surface-3 text-gray-400 hover:text-white',
              )}
            >
              {PROOF_LABEL[k]}
            </button>
          ))}
        </div>
        <CodeInput
          key={kind}
          id="disable-proof"
          kind={kind}
          label={kind === 'totp' ? '6-digit code' : PROOF_LABEL[kind]}
          value={value}
          onChange={setValue}
          error={error}
        />
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} className="min-h-11 sm:min-h-0">Cancel</Button>
          <Button type="submit" variant="danger" loading={isLoading} disabled={!codeReady(kind, value)} className="min-h-11 sm:min-h-0">
            Turn off
          </Button>
        </div>
      </form>
    </Modal>
  );
}
