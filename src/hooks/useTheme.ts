import { useEffect } from 'react';
import { useAppSelector } from '../app/hooks';
import { applyTheme, effectiveUiTheme, readStoredThemeMode, readStoredUiTheme, type ThemeMode } from '../utils/theme';

export function useTheme() {
  const user = useAppSelector((s) => s.auth.user);
  // The saved scheme, drawn only if it is switched on (CLAUDE_THEME_ENABLED). A saved
  // 'claude' renders the default and is never written back.
  const uiTheme = effectiveUiTheme(user?.ui_theme ?? readStoredUiTheme());
  const mode: ThemeMode = user?.theme ?? readStoredThemeMode();

  useEffect(() => {
    applyTheme(uiTheme, mode);
  }, [uiTheme, mode]);

  useEffect(() => {
    if (mode !== 'system') return;

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme(uiTheme, 'system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode, uiTheme]);
}
