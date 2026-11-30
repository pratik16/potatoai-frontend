import { clsx } from 'clsx';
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
 * Phase 6 (contract phase6.md §2): a popover under the model picker in the top bar on wider
 * screens; under 640px a card in the normal flow under the top bar (as in the app), so it
 * can't cover the temporary-chat banner or the picker's own menu.
 */
export function AutoTip({ placement }: { placement: 'popover' | 'card' }) {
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
    <div
      role="note"
      aria-label="About Auto"
      data-testid="auto-tip"
      data-placement={placement}
      className={clsx(
        'rounded-2xl border border-line bg-tip text-fg',
        placement === 'popover'
          ? 'absolute left-1 top-full z-30 mt-1.5 w-[300px] p-4 shadow-raised'
          : 'flex w-full items-start gap-3 px-3.5 py-3 shadow-raised',
      )}
    >
      {placement === 'popover' && (
        <>
          {/* Points up at the model picker. */}
          <span aria-hidden="true" className="absolute -top-1.5 left-6 h-3 w-3 rotate-45 border-l border-t border-line bg-tip" />
          <p className="mb-1 font-semibold">Auto picks the model for you</p>
        </>
      )}
      <p className={clsx('text-[13px] text-fg-secondary', placement === 'card' && 'min-w-0 flex-1')}>{AUTO_TIP_COPY}</p>
      <div className={clsx(placement === 'popover' && 'mt-2.5 flex justify-end')}>
        <button
          type="button"
          onClick={gotIt}
          className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-potato-600 px-4 text-sm font-semibold text-on-primary hover:bg-potato-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 focus-visible:ring-offset-2 focus-visible:ring-offset-surface-0"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
