import { Link, useNavigate } from 'react-router-dom';
import { Settings, BarChart2, LogOut, Keyboard, Activity } from 'lucide-react';
import { setKeyboardShortcutsOpen } from '../../app/uiSlice';
import type { User } from '../../types/auth.types';
import { Avatar } from '../ui/Avatar';
import { useLogoutMutation } from '../../features/auth/authApi';
import { clearCredentials } from '../../features/auth/authSlice';
import { useAppDispatch } from '../../app/hooks';

export function SidebarFooter({ user }: { user: User | null }) {
  const dispatch  = useAppDispatch();
  const navigate  = useNavigate();
  const [logout]  = useLogoutMutation();

  const handleLogout = async () => {
    try { await logout().unwrap(); } catch { /* ignore */ }
    dispatch(clearCredentials());
    navigate('/login');
  };

  return (
    <div className="border-t border-surface-3 p-2">
      <a href="/settings" onClick={(e) => { e.preventDefault(); navigate('/settings'); }} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-gray-400 hover:bg-surface-2 hover:text-white">
        <Settings className="h-4 w-4" /> Settings
      </a>
      <a href="/usage" onClick={(e) => { e.preventDefault(); navigate('/usage'); }} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm text-gray-400 hover:bg-surface-2 hover:text-white">
        <BarChart2 className="h-4 w-4" /> Usage &amp; credits
      </a>
      <button onClick={handleLogout} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-gray-400 hover:bg-surface-2 hover:text-white">
        <LogOut className="h-4 w-4" /> Sign out
      </button>
      <div className="mt-1 flex items-center gap-1 px-1 text-xs text-gray-500">
        {/* U05: the shortcuts, for anyone who doesn't know about "?". Hidden on touch screens. */}
        <button
          type="button"
          onClick={() => dispatch(setKeyboardShortcutsOpen(true))}
          className="inline-flex items-center gap-1 rounded px-1 py-1 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:hidden"
        >
          <Keyboard className="h-3.5 w-3.5" aria-hidden="true" /> Shortcuts
        </button>
        <span aria-hidden="true" className="[@media(pointer:coarse)]:hidden">·</span>
        <Link
          to="/status"
          className="inline-flex items-center gap-1 rounded px-1 py-1 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:min-h-11"
        >
          <Activity className="h-3.5 w-3.5" aria-hidden="true" /> Status
        </Link>
      </div>
      {user && (
        <div className="mt-1 flex items-center gap-2 rounded-lg px-2 py-2">
          <Avatar src={user.avatar_url} name={user.full_name ?? user.username} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-white">{user.full_name ?? user.username ?? user.name}</p>
          </div>
        </div>
      )}
    </div>
  );
}
