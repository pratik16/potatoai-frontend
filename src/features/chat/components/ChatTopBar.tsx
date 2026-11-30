import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Share, MoreHorizontal, FolderInput, Share2 } from 'lucide-react';
import { clsx } from 'clsx';
import type { ChatDetail } from '../../../types/chat.types';
import { ShareChatDialog } from './ShareChatDialog';
import { timeAgo } from '../../../utils/formatDate';
import { MoveToProjectDialog } from './MoveToProjectDialog';
import { ModelSelector } from './ModelSelector';
import { AutoTip } from './AutoTip';
import { SidebarToggle } from '../../../components/layout/SidebarToggle';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { topBarPill } from './topBarStyles';

const iconBtn =
  'inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-fg hover:bg-surface-2 ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 disabled:opacity-40';

const menuItem =
  'flex min-h-11 w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-fg hover:bg-surface-2 ' +
  'focus-visible:bg-surface-2 focus-visible:outline-none';

interface ChatTopBarProps {
  /** The chat's title, for screen readers (the bar itself shows the model picker). */
  title?: string;
  /** The open chat: Share and More are offered for it. */
  chat?: ChatDetail;
  /** Right-hand side on screens without a chat (the temporary-chat switch, a project link). */
  actions?: ReactNode;
}

/**
 * Phase 6 (contract phase6.md §2): the top bar of the chat screens. Left: "Open sidebar"
 * while it is closed, then the model picker (with the Auto tip under it). Right: the
 * screen's actions; for a saved chat, "Share" and "More".
 */
export function ChatTopBar({ title, chat, actions }: ChatTopBarProps) {
  const chatId = chat ? chat.id ?? chat._id : null;
  const wide = useMediaQuery('(min-width: 640px)');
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
    <header
      data-testid="chat-top-bar"
      className={clsx(
        'relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-2 px-2 py-2 sm:px-4',
        chat && 'border-b border-line',
      )}
    >
      {title && <h1 className="sr-only">{title}</h1>}
      <div className="flex min-w-0 items-center gap-1">
        <SidebarToggle />
        <div className="relative min-w-0">
          <ModelSelector />
          {wide && <AutoTip placement="popover" />}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {actions}
        {chat && !temporary && (<>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            disabled={!chatId}
            aria-label={shared ? 'Share chat (shared)' : 'Share chat'}
            title={shared ? `Shared${updated ? `, last updated ${updated}` : ''}` : 'Share chat'}
            className={topBarPill}
          >
            <Share className="h-4 w-4" aria-hidden="true" />
            Share
            {shared && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />}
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
              className={iconBtn}
            >
              <MoreHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
            {menuOpen && (
              <div
                ref={menuRef}
                role="menu"
                aria-label="Chat options"
                onKeyDown={onMenuKey}
                className="absolute right-0 top-12 z-40 w-64 rounded-xl border border-line bg-raised p-1.5 shadow-raised"
              >
                <button type="button" role="menuitem" onClick={() => pick(setShareOpen)} className={menuItem}>
                  <Share2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block">Share…</span>
                    {shared && (
                      <span className="block text-xs text-fg-secondary" data-testid="menu-share-status">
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
      </div>

      {!wide && <div className="basis-full empty:hidden"><AutoTip placement="card" /></div>}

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
