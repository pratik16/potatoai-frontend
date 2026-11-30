import { useEffect, useLayoutEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { setOnline } from '../../app/uiSlice';
import { Sidebar } from './Sidebar';
import { SidebarToggle } from './SidebarToggle';
import { Toast } from '../ui/Toast';
import { useKeyboard } from '../../hooks/useKeyboard';
import { useTheme } from '../../hooks/useTheme';
import { KeyboardShortcutsDialog } from '../../features/shortcuts/KeyboardShortcutsDialog';

export function AppLayout() {
  useKeyboard();
  useTheme();

  // Deliberately NOT useDocumentTitle (plain useEffect) here: React fires child
  // effects before parent effects on mount, so when a page (child of AppLayout)
  // and AppLayout mount together in the same commit - e.g. right after login, or
  // a hard reload straight into an authenticated route - a plain useEffect default
  // here would run *after* the page's own useDocumentTitle and clobber it back to
  // the generic title. useLayoutEffect runs in the layout phase, which completes
  // (for the whole tree, parent included) strictly before any passive useEffect
  // fires, so this default always applies first and the page's useDocumentTitle
  // (a passive effect) reliably overrides it. Verified in the browser: without
  // this, /chat/new right after login was stuck showing the AppLayout default
  // instead of the page's title.
  useLayoutEffect(() => {
    document.title = 'PotatoAIHub | PotatoChat';
  }, []);

  const dispatch    = useAppDispatch();
  const location    = useLocation();
  // Chat screens put "Open sidebar" in their top bar (ChatHeader); other pages float it.
  const chatScreen  = /^\/(chat\/|projects\/[^/]+\/new$)/.test(location.pathname);
  const isOnline    = useAppSelector((s) => s.ui.isOnline);
  const toast       = useAppSelector((s) => s.ui.toast);

  useEffect(() => {
    const online  = () => dispatch(setOnline(true));
    const offline = () => dispatch(setOnline(false));
    window.addEventListener('online',  online);
    window.addEventListener('offline', offline);
    return () => {
      window.removeEventListener('online',  online);
      window.removeEventListener('offline', offline);
    };
  }, [dispatch]);

  return (
    <div className="flex h-screen overflow-hidden bg-surface-0 text-sm text-fg">
      {!isOnline && (
        <div role="status" className="fixed left-0 right-0 top-0 z-50 py-2 text-center text-xs" style={{ backgroundColor: 'var(--color-warning-bg)', color: 'var(--color-warning-text)' }}>
          You&apos;re offline. Reconnect to continue.
        </div>
      )}

      <Sidebar />

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Chat screens put the toggle in their top bar; other pages get a row of their own
            (empty, and hidden, while the sidebar is open) so it never covers their header. */}
        {!chatScreen && <div className="flex shrink-0 px-2 pt-2 empty:hidden"><SidebarToggle /></div>}
        <Outlet />
      </main>

      <KeyboardShortcutsDialog />
      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  );
}
