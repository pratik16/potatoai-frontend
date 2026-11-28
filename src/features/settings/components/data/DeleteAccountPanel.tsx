import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Input } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useAppDispatch, useAppSelector } from '../../../../app/hooks';
import { clearCredentials } from '../../../auth/authSlice';
import { useDeleteAccountMutation, useGetSettingsQuery } from '../../settingsApi';
import { apiErrorMessage, asApiError, isNetworkError } from '../../../../utils/apiError';
import type { DeleteAccountRequest } from '../../../../types/auth.types';
import { CodeInput } from '../security/CodeInput';
import { codeReady } from '../security/codeReady';

/**
 * Settings > Your data > Delete account (A15, contract phase3.md §2). The API revokes
 * every session at once and deletes the data in a background job, so on 202 the client
 * signs out with a full page load (no cached account data survives in memory).
 */
export function DeleteAccountPanel() {
  const [open, setOpen] = useState(false);
  const isOnline = useAppSelector((s) => s.ui.isOnline);

  return (
    <section aria-labelledby="delete-heading" className="rounded-xl border border-red-500/30 bg-surface-1 p-4 sm:p-5">
      <h3 id="delete-heading" className="mb-1 font-medium text-white">Delete your account</h3>
      <p className="mb-3 text-sm text-gray-400">
        Permanently deletes your account and everything in it. Download your data first if you want a copy.
      </p>
      <Button type="button" variant="danger" onClick={() => setOpen(true)} disabled={!isOnline} className="min-h-11 sm:min-h-0">
        <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete account…
      </Button>
      <DeleteAccountDialog open={open} onClose={() => setOpen(false)} />
    </section>
  );
}

function DeleteAccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const { data: settings } = useGetSettingsQuery(undefined, { skip: !open });
  const [deleteAccount, { isLoading }] = useDeleteAccountMutation();

  const [password, setPassword]   = useState('');
  const [typed, setTyped]         = useState('');
  const [code, setCode]           = useState('');
  const [useRecovery, setRecovery] = useState(false);
  // The server can ask for a code even if the cached settings say 2FA is off.
  const [needCode, setNeedCode]   = useState(false);
  const [errors, setErrors]       = useState<{ password?: string; code?: string; form?: string }>({});

  useEffect(() => {
    if (!open) return;
    setPassword(''); setTyped(''); setCode(''); setRecovery(false); setNeedCode(false); setErrors({});
  }, [open]);

  const twoFactor = needCode || settings?.two_factor_enabled === true;
  const codeKind  = useRecovery ? 'recovery' : 'totp';
  const ready = typed === 'DELETE' && password.length > 0 && (!twoFactor || codeReady(codeKind, code));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setErrors({});
    const body: DeleteAccountRequest = { confirmation: 'DELETE', password };
    if (twoFactor) {
      if (useRecovery) body.recovery_code = code.trim();
      else body.code = code;
    }
    try {
      await deleteAccount(body).unwrap();
      dispatch(clearCredentials());
      // A full load: drops every cached query along with the session.
      window.location.replace('/login?account_deleted=1');
    } catch (err) {
      const errCode = asApiError(err).data?.code;
      switch (errCode) {
        case 'INVALID_PASSWORD':
          setErrors({ password: "That password isn't right." });
          return;
        case 'TWO_FACTOR_REQUIRED_FOR_DELETE':
          setNeedCode(true);
          setErrors({ code: 'Two-step sign-in is on: enter a code from your authenticator app too.' });
          return;
        case 'TWO_FACTOR_INVALID_CODE':
          setErrors({ code: useRecovery ? "That recovery code didn't work." : "That code didn't match. Enter the newest code your app shows." });
          setCode('');
          return;
      }
      setErrors({
        form: isNetworkError(err)
          ? "You're offline. Nothing was deleted. Reconnect and try again."
          : apiErrorMessage(err, "Couldn't delete your account. Nothing was deleted. Please try again."),
      });
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Delete your account?" role="alertdialog" className="max-w-md">
      <form onSubmit={submit} noValidate>
        <div className="mb-4 space-y-2 text-sm text-gray-300">
          <p>This can&apos;t be undone. It deletes:</p>
          <ul className="list-disc space-y-1 pl-5 text-gray-400">
            <li>your chats, projects, prompts, files and generated images</li>
            <li>your credits, usage history and share links</li>
            <li>any paid plan, which is cancelled</li>
          </ul>
          <p className="text-gray-400">You&apos;re signed out on every device straight away. The rest is removed in the background within a few minutes.</p>
        </div>

        <div className="flex flex-col gap-4">
          <Input
            id="delete-password"
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            aria-invalid={!!errors.password || undefined}
          />
          <p className="-mt-2 text-xs text-gray-500">
            Signed up with Google or GitHub and never set a password?{' '}
            <Link to="/delete-account" className="text-potato-500 hover:text-potato-400">Send us a deletion request</Link> instead.
          </p>

          {twoFactor && (
            <div>
              <CodeInput
                key={codeKind}
                id="delete-code"
                kind={codeKind}
                label={useRecovery ? 'Recovery code' : 'Code from your authenticator app'}
                value={code}
                onChange={setCode}
                error={errors.code}
              />
              <button
                type="button"
                onClick={() => { setRecovery((v) => !v); setCode(''); }}
                className="mt-1 min-h-11 rounded text-xs text-potato-500 hover:text-potato-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 sm:min-h-0"
              >
                {useRecovery ? 'Use a code from your app instead' : 'Use a recovery code instead'}
              </button>
            </div>
          )}

          <Input
            id="delete-confirm"
            label="Type DELETE to confirm"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>

        {errors.form && <p role="alert" className="mt-4 text-sm text-red-400">{errors.form}</p>}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} className="min-h-11 sm:min-h-0">Cancel</Button>
          <Button type="submit" variant="danger" loading={isLoading} disabled={!ready} className="min-h-11 sm:min-h-0">
            Delete my account
          </Button>
        </div>
      </form>
    </Modal>
  );
}
