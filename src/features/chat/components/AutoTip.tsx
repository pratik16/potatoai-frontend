import { Sparkles } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { dismissAutoTip } from '../../../app/uiSlice';
import { updateUser } from '../../auth/authSlice';
import { useGetSettingsQuery, useMarkAutoTipSeenMutation } from '../../settings/settingsApi';

export const AUTO_TIP_COPY =
  'Auto picks a cheaper model for simple questions and a stronger one for hard ones. You can choose a model yourself any time.';

/**
 * U10 (contract phase5.md §2): explain Auto once, the first time it is the selected model.
 * The seen flag lives on the server (`auto_tip_seen_at`), so it never shows again on any
 * device. Read from `GET /user/settings`, not the stored auth user, which can be stale on
 * a device that signed in before the tip was dismissed elsewhere. Hidden while that read
 * is loading or has failed, and when the API doesn't send the field at all.
 *
 * Rendered in the normal flow under the composer (never floating), so at 375px it can't
 * cover the temporary-chat banner or the picker's own menu.
 */
export function AutoTip() {
  const dispatch      = useAppDispatch();
  const signedIn      = useAppSelector((s) => s.auth.isAuthenticated);
  const storedSeen    = useAppSelector((s) => s.auth.user?.auto_tip_seen_at);
  const dismissed     = useAppSelector((s) => s.ui.autoTipDismissed);
  const selectedModel = useAppSelector((s) => s.chat.selectedModel);
  const onAuto        = selectedModel === 'auto';
  const { seen } = useGetSettingsQuery(undefined, {
    skip: !signedIn || dismissed || !!storedSeen || !onAuto,
    selectFromResult: ({ data }) => ({ seen: data?.auto_tip_seen_at }),
  });
  const [markSeen] = useMarkAutoTipSeenMutation();

  if (!signedIn || dismissed || storedSeen || !onAuto || seen !== null) return null;

  const gotIt = () => {
    dispatch(dismissAutoTip());
    dispatch(updateUser({ auto_tip_seen_at: new Date().toISOString() }));
    void markSeen();
  };

  return (
    <div className="mt-2 flex justify-end">
      <div
        role="note"
        aria-label="About Auto"
        data-testid="auto-tip"
        className="relative flex w-full max-w-sm flex-wrap items-start gap-x-3 gap-y-2 rounded-xl border border-surface-3 bg-surface-1 px-3 py-2.5 text-xs shadow-sm"
      >
        {/* Points up at the model picker, which sits at the right of the composer's toolbar. */}
        <span
          aria-hidden="true"
          className="absolute -top-1.5 right-10 h-3 w-3 rotate-45 border-l border-t border-surface-3 bg-surface-1"
        />
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-potato-500" aria-hidden="true" />
        <p className="min-w-0 flex-1 basis-40 text-gray-300">{AUTO_TIP_COPY}</p>
        <button
          type="button"
          onClick={gotIt}
          className="ml-auto inline-flex h-7 shrink-0 items-center rounded-lg bg-surface-3 px-3 font-medium text-white hover:bg-surface-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:h-11"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
