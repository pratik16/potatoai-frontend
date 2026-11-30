import { clsx } from 'clsx';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { showToast } from '../../../app/uiSlice';
import { updateUser } from '../../auth/authSlice';
import { useUpdateSettingsMutation } from '../settingsApi';
import {
  AVAILABLE_UI_THEMES, THEME_MODES, UI_THEMES, effectiveUiTheme, type ThemeMode, type UiTheme,
} from '../../../utils/theme';

function ChoiceButton({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={clsx(
        'min-h-11 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500',
        selected
          ? 'bg-potato-600 text-on-primary'
          : 'bg-surface-2 text-fg-secondary hover:bg-surface-3 hover:text-fg',
      )}
    >
      {label}
    </button>
  );
}

export function AppearanceSection() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const [update] = useUpdateSettingsMutation();

  if (!user) return null;

  const mode = user.theme ?? 'dark';
  // Only offered while more than one scheme is switched on (CLAUDE_THEME_ENABLED).
  const schemes = AVAILABLE_UI_THEMES;
  const scheme = effectiveUiTheme(user.ui_theme);

  const save = async (patch: Partial<{ theme: ThemeMode; ui_theme: UiTheme }>) => {
    dispatch(updateUser(patch));
    try {
      await update(patch).unwrap();
    } catch {
      dispatch(showToast({ message: 'Could not save appearance settings', type: 'error' }));
    }
  };

  return (
    <div>
      <h2 className="text-lg font-semibold text-white">Appearance</h2>
      <p className="mb-6 text-sm text-gray-400">Customise the look of PotatoChat.</p>

      <div className="space-y-6">
        <div className="rounded-xl border border-surface-3 bg-surface-1 p-5">
          <h3 id="appearance-mode" className="mb-1 text-sm font-medium text-white">Theme</h3>
          <p className="mb-4 text-xs text-gray-500">Light, dark, or match your system preference.</p>
          <div role="group" aria-labelledby="appearance-mode" className="flex flex-wrap gap-2" data-testid="theme-modes">
            {THEME_MODES.map((m) => (
              <ChoiceButton
                key={m.id}
                label={m.label}
                selected={mode === m.id}
                onClick={() => save({ theme: m.id })}
              />
            ))}
          </div>
        </div>

        {schemes.length > 1 && (
          <div className="rounded-xl border border-surface-3 bg-surface-1 p-5">
            <h3 id="appearance-scheme" className="mb-1 text-sm font-medium text-white">Colour scheme</h3>
            <p className="mb-4 text-xs text-gray-500">{UI_THEMES[scheme].description}</p>
            <div role="group" aria-labelledby="appearance-scheme" className="flex flex-wrap gap-2" data-testid="colour-schemes">
              {schemes.map((id) => (
                <ChoiceButton
                  key={id}
                  label={UI_THEMES[id].name}
                  selected={scheme === id}
                  onClick={() => save({ ui_theme: id })}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
