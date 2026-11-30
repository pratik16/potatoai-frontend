import { PanelLeft } from 'lucide-react';
import { clsx } from 'clsx';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { setSidebarOpen } from '../../app/uiSlice';

/**
 * "Open sidebar", shown while the sidebar is closed: at the left of a chat's top bar, or
 * floating on the other pages (AppLayout). Renders nothing while the sidebar is open.
 */
export function SidebarToggle({ className }: { className?: string }) {
  const dispatch = useAppDispatch();
  const open = useAppSelector((s) => s.ui.sidebarOpen);
  if (open) return null;
  return (
    <button
      type="button"
      data-sidebar-toggle
      onClick={() => dispatch(setSidebarOpen(true))}
      aria-label="Open sidebar"
      title="Open sidebar"
      aria-controls="app-sidebar"
      aria-expanded={false}
      className={clsx(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-fg-secondary hover:bg-surface-2 hover:text-fg',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500',
        className,
      )}
    >
      <PanelLeft className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
