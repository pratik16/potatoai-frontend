import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Settings, BarChart2, LogOut, Keyboard, Activity, Coins } from 'lucide-react';
import { clsx } from 'clsx';
import { setKeyboardShortcutsOpen } from '../../app/uiSlice';
import type { User } from '../../types/auth.types';
import { Avatar } from '../ui/Avatar';
import { useLogoutMutation } from '../../features/auth/authApi';
import { clearCredentials } from '../../features/auth/authSlice';
import { useAppDispatch } from '../../app/hooks';
import { formatBalance } from '../../utils/formatCredits';

const menuItem =
  'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-fg hover:bg-surface-2 ' +
  'focus-visible:bg-surface-2 focus-visible:outline-none';

/** The balance and a way to buy more (contract phase6.md §3). Low balances say so in colour. */
function CreditsRow({ balance }: { balance: number }) {
  const low = balance < 10;
  return (
    <Link
      to="/usage#buy-credits"
      data-testid="sidebar-credits"
      className="flex min-h-11 items-center justify-between gap-2 rounded-[10px] bg-credits-row px-3 text-sm text-fg hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
    >
      <span className="flex min-w-0 items-center gap-2">
        <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span
          className="truncate"
          style={low ? { color: balance <= 0 ? 'var(--color-error)' : 'var(--color-warning-strong, var(--color-warning))' } : undefined}
        >
          {formatBalance(balance)} credits
        </span>
      </span>
      <span className="shrink-0 text-[13px] text-link">Buy more</span>
    </Link>
  );
}

export function SidebarFooter({ user }: { user: User | null }) {
  const dispatch  = useAppDispatch();
  const navigate  = useNavigate();
  const [logout]  = useLogoutMutation();
  const [open, setOpen] = useState(false);
  const menuRef    = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !triggerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const handleLogout = async () => {
    setOpen(false);
    try { await logout().unwrap(); } catch { /* ignore */ }
    dispatch(clearCredentials());
    navigate('/login');
  };

  const onMenuKey = (e: KeyboardEvent) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
      .filter((el) => el.offsetParent !== null);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); triggerRef.current?.focus(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    if (e.key === 'Home') { e.preventDefault(); items[0]?.focus(); }
    if (e.key === 'End') { e.preventDefault(); items[items.length - 1]?.focus(); }
    if (e.key === 'Tab') setOpen(false);
  };

  const name = user ? (user.full_name ?? user.username ?? user.name ?? '') : '';

  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-t border-line px-2.5 pb-3 pt-2.5">
      {user && <CreditsRow balance={user.credit_balance ?? 0} />}

      {user && (
        <div className="relative">
          {open && (
            <div
              ref={menuRef}
              role="menu"
              aria-label="Settings and account"
              onKeyDown={onMenuKey}
              className="absolute bottom-full left-0 right-0 z-50 mb-1.5 rounded-xl border border-line bg-raised p-1.5 shadow-raised"
            >
              {user.email && <p className="truncate px-3 pb-1.5 pt-1 text-xs text-fg-muted">{user.email}</p>}
              <Link to="/settings" role="menuitem" onClick={() => setOpen(false)} className={menuItem}>
                <Settings className="h-4 w-4 shrink-0" aria-hidden="true" /> Settings
              </Link>
              <Link to="/usage" role="menuitem" onClick={() => setOpen(false)} className={menuItem}>
                <BarChart2 className="h-4 w-4 shrink-0" aria-hidden="true" /> Usage &amp; credits
              </Link>
              {/* U05: the shortcuts, for anyone who doesn't know about "?". Hidden on touch screens. */}
              <button
                type="button"
                role="menuitem"
                onClick={() => { setOpen(false); dispatch(setKeyboardShortcutsOpen(true)); }}
                className={clsx(menuItem, '[@media(pointer:coarse)]:hidden')}
              >
                <Keyboard className="h-4 w-4 shrink-0" aria-hidden="true" /> Keyboard shortcuts
              </button>
              <Link to="/status" role="menuitem" onClick={() => setOpen(false)} className={menuItem}>
                <Activity className="h-4 w-4 shrink-0" aria-hidden="true" /> Status
              </Link>
              <div className="my-1 border-t border-line" />
              <button type="button" role="menuitem" onClick={handleLogout} className={menuItem}>
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" /> Sign out
              </button>
            </div>
          )}
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={open}
            data-testid="account-button"
            className="flex min-h-12 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
          >
            <Avatar src={user.avatar_url} name={name || null} size="sm" />
            <span className="flex min-w-0 flex-1 flex-col leading-tight">
              <span className="truncate text-sm text-fg">{name}</span>
              <span className="truncate text-xs text-fg-muted">Settings and account</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
