import { Fragment, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { setKeyboardShortcutsOpen } from '../../app/uiSlice';
import { Modal } from '../../components/ui/Modal';
import { SHORTCUTS, isMacLike, keyLabel, keyName } from './shortcuts';

function Keys({ keys, mac }: { keys: string[]; mac: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {/* Screen readers hear "Control plus K"; the caps are for the eye. */}
      <span className="sr-only">{keys.map((k) => keyName(k, mac)).join(' plus ')}</span>
      {keys.map((k, i) => (
        <Fragment key={k + i}>
          {i > 0 && !mac && <span aria-hidden="true" className="text-xs text-gray-600">+</span>}
          <kbd
            aria-hidden="true"
            className="inline-flex min-w-[1.75rem] items-center justify-center rounded-md border border-surface-3 bg-surface-2 px-1.5 py-0.5 font-sans text-xs font-medium text-white"
          >
            {keyLabel(k, mac)}
          </kbd>
        </Fragment>
      ))}
    </span>
  );
}

/** U05: every shortcut, with Cmd on a Mac and Ctrl elsewhere. Opened by ?, Ctrl/Cmd+/ or the sidebar. */
export function KeyboardShortcutsDialog() {
  const dispatch = useAppDispatch();
  const open     = useAppSelector((s) => s.ui.keyboardShortcutsOpen);
  const mac      = useMemo(isMacLike, []);

  return (
    <Modal open={open} onClose={() => dispatch(setKeyboardShortcutsOpen(false))} title="Keyboard shortcuts" className="max-w-md">
      <dl data-testid="shortcuts-list" className="divide-y divide-surface-3">
        {SHORTCUTS.map((s) => (
          <div key={s.label} className="flex items-start justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
            <dt className="min-w-0 text-sm text-gray-300">
              <span data-testid="shortcut-label">{s.label}</span>
              {s.note && <span className="mt-0.5 block text-xs text-gray-500">{s.note}</span>}
            </dt>
            <dd className="flex shrink-0 flex-col items-end gap-1 text-right">
              <Keys keys={s.keys} mac={mac} />
              {s.alt && (
                <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                  or <Keys keys={s.alt} mac={mac} />
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
