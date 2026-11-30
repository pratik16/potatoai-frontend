export type UiTheme = 'potato' | 'claude';
export type ThemeMode = 'dark' | 'light' | 'system';

/**
 * Replica Phase 6 (contract phase6.md, owner decision): the Claude colour scheme stays in
 * code (styles/tokens.css) but is switched off. While this is false:
 *  - the Appearance settings offer Light / Dark / System only, no colour scheme;
 *  - a user whose saved `ui_theme` is `claude` sees the default scheme. Nothing is written
 *    back to the server: their choice is kept for when this is turned on again.
 * public/theme-boot.js carries the same constant (it runs before the bundle); keep both equal.
 */
export const CLAUDE_THEME_ENABLED = false;

export const DEFAULT_UI_THEME: UiTheme = 'potato';

export const UI_THEMES: Record<UiTheme, {
  id: UiTheme;
  name: string;
  description: string;
  preview: { bg: string; surface: string; accent: string; text: string };
}> = {
  potato: {
    id: 'potato',
    name: 'Potato',
    description: 'Neutral monochrome, the PotatoChat look.',
    preview: { bg: '#0d0d0d', surface: '#1f1f1f', accent: '#22d3ee', text: '#f5f5f5' },
  },
  claude: {
    id: 'claude',
    name: 'Claude',
    description: 'Warm cream and terracotta.',
    preview: { bg: '#faf9f5', surface: '#efe9de', accent: '#c96442', text: '#141413' },
  },
};

/** The colour schemes the Appearance settings offer. Only the default while Claude is off. */
export const AVAILABLE_UI_THEMES: UiTheme[] = CLAUDE_THEME_ENABLED ? ['potato', 'claude'] : ['potato'];

export const THEME_MODES: { id: ThemeMode; label: string }[] = [
  { id: 'light',  label: 'Light' },
  { id: 'dark',   label: 'Dark' },
  { id: 'system', label: 'System' },
];

export const UI_THEME_STORAGE_KEY = 'potatochat_ui_theme';

/** The scheme to draw for a saved choice: a switched-off scheme falls back to the default. */
export function effectiveUiTheme(saved: UiTheme | null | undefined): UiTheme {
  if (saved && AVAILABLE_UI_THEMES.includes(saved)) return saved;
  return DEFAULT_UI_THEME;
}

export function resolveThemeMode(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return mode;
}

/** The saved scheme (the user's, else this browser's), before the flag is applied. */
export function readStoredUiTheme(): UiTheme {
  try {
    const auth = JSON.parse(localStorage.getItem('auth') ?? 'null') as { user?: { ui_theme?: UiTheme } } | null;
    const fromUser = auth?.user?.ui_theme;
    if (fromUser === 'potato' || fromUser === 'claude') return fromUser;

    const stored = localStorage.getItem(UI_THEME_STORAGE_KEY);
    if (stored === 'potato' || stored === 'claude') return stored;
  } catch {
    /* ignore */
  }
  return DEFAULT_UI_THEME;
}

export function readStoredThemeMode(): ThemeMode {
  try {
    const auth = JSON.parse(localStorage.getItem('auth') ?? 'null') as { user?: { theme?: ThemeMode } } | null;
    const fromUser = auth?.user?.theme;
    if (fromUser === 'dark' || fromUser === 'light' || fromUser === 'system') return fromUser;
  } catch {
    /* ignore */
  }
  return 'dark';
}

/** Apply color scheme + light/dark mode to <html>. */
export function applyTheme(uiTheme: UiTheme, mode: ThemeMode) {
  const root = document.documentElement;
  root.dataset.colorScheme = effectiveUiTheme(uiTheme);

  const resolved = resolveThemeMode(mode);
  root.dataset.theme = resolved;
  root.classList.toggle('dark', resolved === 'dark');
}
