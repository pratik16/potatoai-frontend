import { useEffect, useRef, useState } from 'react';
import { Pencil, Share2, MoreHorizontal, FolderInput } from 'lucide-react';
import { clsx } from 'clsx';
import { CreditPill } from '../../../components/ui/CreditPill';
import type { ChatDetail } from '../../../types/chat.types';
import { ShareChatDialog } from './ShareChatDialog';
import { timeAgo } from '../../../utils/formatDate';
import { MoveToProjectDialog } from './MoveToProjectDialog';

const iconBtn =
  'inline-flex h-8 w-8 items-center justify-center rounded text-gray-500 hover:text-white ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11';

const menuItem =
  'flex w-full items-start gap-2 px-3 py-2 text-left text-sm text-gray-300 hover:bg-surface-2 hover:text-white ' +
  'focus-visible:bg-surface-2 focus-visible:text-white focus-visible:outline-none min-h-11 sm:min-h-0';

export function ChatTopBar({ title, chat }: { title: string; chat?: ChatDetail }) {
  const chatId = chat ? chat.id ?? chat._id : null;
  const [menuOpen, setMenuOpen]   = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [moveOpen, setMoveOpen]   = useState(false);
  const menuRef    = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const shared  = chat?.share ?? null;
  // F007: temporary chats can't be shared or moved (the API answers 409 TEMPORARY_CHAT).
  const temporary = chat?.temporary === true;
  const updated = shared ? timeAgo(shared.updated_at) : null;

  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !triggerRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') { e.preventDefault(); setMenuOpen(false); triggerRef.current?.focus(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    if (e.key === 'Tab') setMenuOpen(false);
  };

  const pick = (open: (v: boolean) => void) => { setMenuOpen(false); open(true); };

  return (
    <header className="flex items-center justify-between gap-2 border-b border-surface-3 px-4 py-3">
      <h1 className="min-w-0 max-w-sm truncate text-sm font-medium text-white">{title}</h1>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        {/* Not wired yet (no handler): rename lives in the sidebar menu. Labelled for screen readers. */}
        <button type="button" aria-label="Rename chat" title="Rename chat" className={clsx(iconBtn, 'hidden sm:inline-flex')}>
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </button>
        {!temporary && (<>
        <button
          type="button"
          onClick={() => setShareOpen(true)}
          disabled={!chatId}
          aria-label={shared ? 'Share chat (shared)' : 'Share chat'}
          title={shared ? `Shared${updated ? `, last updated ${updated}` : ''}` : 'Share chat'}
          className={clsx(iconBtn, shared && 'text-potato-600', 'disabled:opacity-40')}
        >
          <Share2 className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="relative">
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            disabled={!chatId}
            aria-label="More chat options"
            title="More chat options"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className={clsx(iconBtn, 'disabled:opacity-40')}
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
          {menuOpen && (
            <div
              ref={menuRef}
              role="menu"
              aria-label="Chat options"
              onKeyDown={onMenuKey}
              className="absolute right-0 top-9 z-40 w-60 rounded-lg border border-surface-3 bg-surface-1 py-1 shadow-xl"
            >
              <button type="button" role="menuitem" onClick={() => pick(setShareOpen)} className={menuItem}>
                <Share2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block">Share…</span>
                  {shared && (
                    <span className="block text-xs text-gray-500" data-testid="menu-share-status">
                      Shared{updated ? `, last updated ${updated}` : ''}
                    </span>
                  )}
                </span>
              </button>
              <button type="button" role="menuitem" onClick={() => pick(setMoveOpen)} className={menuItem}>
                <FolderInput className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {chat?.project_id ? 'Move to another project…' : 'Move to project…'}
              </button>
            </div>
          )}
        </div>
        </>)}
        <CreditPill />
      </div>

      {chatId && (
        <>
          <ShareChatDialog open={shareOpen} onClose={() => setShareOpen(false)} chatId={chatId} />
          <MoveToProjectDialog
            open={moveOpen}
            onClose={() => setMoveOpen(false)}
            chatId={chatId}
            currentProjectId={chat?.project_id}
          />
        </>
      )}
    </header>
  );
}
