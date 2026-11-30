(function () {
  // Must equal CLAUDE_THEME_ENABLED in src/utils/theme.ts (this runs before the bundle).
  // While false, a saved 'claude' scheme paints the default 'potato' scheme.
  var CLAUDE_THEME_ENABLED = false;

  function resolveMode(mode) {
    if (mode === 'system') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return mode === 'light' ? 'light' : 'dark';
  }

  function apply(uiTheme, mode) {
    var root = document.documentElement;
    root.dataset.colorScheme = uiTheme === 'claude' && CLAUDE_THEME_ENABLED ? 'claude' : 'potato';

    var resolved = resolveMode(mode);
    root.dataset.theme = resolved;
    root.classList.toggle('dark', resolved === 'dark');
  }

  try {
    var auth = JSON.parse(localStorage.getItem('auth') || 'null');
    var user = auth && auth.user;
    var uiTheme = (user && user.ui_theme) || localStorage.getItem('potatochat_ui_theme') || 'potato';
    var mode = (user && user.theme) || 'dark';
    apply(uiTheme, mode);
  } catch (e) {
    apply('potato', 'dark');
  }
})();
