import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MoreHorizontal, Star, Pencil, Trash2, Share2, FolderInput } from 'lucide-react';
import { clsx } from 'clsx';
import type { ChatMeta } from '../../types/chat.types';
import { useUpdateChatMutation, useDeleteChatMutation, useToggleStarMutation } from '../../features/chat/chatApi';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { setActiveChat, clearMessages } from '../../features/chat/chatSlice';
import { showToast } from '../../app/uiSlice';
import { ShareChatDialog } from '../../features/chat/components/ShareChatDialog';
import { MoveToProjectDialog } from '../../features/chat/components/MoveToProjectDialog';

interface Props { chat: ChatMeta; active: boolean; }

export function SidebarChatItem({ chat, active }: Props) {
  const dispatch    = useAppDispatch();
  const navigate    = useNavigate();
  const activeChatId = useAppSelector((s) => s.chat.activeChatId);

  const [menuOpen,   setMenuOpen]   = useState(false);
  const [renaming,   setRenaming]   = useState(false);
  const [title,      setTitle]      = useState(chat.title || 'New chat');
  const [shareOpen,  setShareOpen]  = useState(false);
  const [moveOpen,   setMoveOpen]   = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [updateChat]  = useUpdateChatMutation();
  const [deleteChat]  = useDeleteChatMutation();
  const [toggleStar]  = useToggleStarMutation();

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    if (renaming) inputRef.current?.select();
  }, [renaming]);

  const handleRename = async () => {
    setRenaming(false);
    if (title.trim() && title !== chat.title) {
      try {
        await updateChat({ id: chat.id ?? chat._id, title: title.trim() }).unwrap();
      } catch {
        dispatch(showToast({ message: 'Failed to rename chat', type: 'error' }));
        setTitle(chat.title || 'New chat');
      }
    }
  };

  const handleDelete = async () => {
    setMenuOpen(false);
    if (!window.confirm('Delete this chat?')) return;
    try {
      await deleteChat(chat.id ?? chat._id).unwrap();
      if ((chat.id ?? chat._id) === activeChatId) {
        dispatch(setActiveChat(null));
        dispatch(clearMessages());
        navigate('/chat/new', { replace: true });
      }
    } catch {
      dispatch(showToast({ message: 'Failed to delete chat', type: 'error' }));
    }
  };

  const handleStar = async () => {
    setMenuOpen(false);
    await toggleStar(chat.id ?? chat._id);
  };

  const chatId = chat.id ?? chat._id;

  const menuItem =
    'flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm text-fg hover:bg-surface-2 ' +
    'focus-visible:bg-surface-2 focus-visible:outline-none [@media(pointer:coarse)]:min-h-11';

  return (
    <div className={clsx('group relative flex items-center rounded-[10px] transition-colors', active ? 'bg-selected' : 'hover:bg-surface-2')}>
      {renaming ? (
        <input
          ref={inputRef}
          value={title}
          aria-label="Chat title"
          onChange={(e) => setTitle(e.target.value)}
          onBlur={handleRename}
          onKeyDown={(e) => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') { e.preventDefault(); setRenaming(false); setTitle(chat.title || 'New chat'); } }}
          className="min-h-11 flex-1 rounded-[10px] bg-transparent px-3 text-sm text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
        />
      ) : (
        <Link
          to={`/chat/${chatId}`}
          aria-current={active ? 'page' : undefined}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-[10px] px-3 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-potato-500"
        >
          {chat.starred && <Star className="h-3 w-3 shrink-0 fill-current text-starred" aria-label="Starred" />}
          <span className="truncate">{chat.title || 'New chat'}</span>
        </Link>
      )}

      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={(e) => { e.preventDefault(); setMenuOpen((o) => !o); }}
          aria-label={`Options for ${chat.title || 'New chat'}`}
          title="Chat options"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          className={clsx(
            'flex h-11 w-9 items-center justify-center rounded-[10px] text-fg-secondary hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-potato-500 [@media(pointer:coarse)]:w-11',
            // Hover-reveal only where hovering exists (U01); always shown on touch, and on keyboard focus.
            menuOpen || active ? 'opacity-100' : 'opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
          )}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-10 z-50 w-48 rounded-xl border border-line bg-raised p-1.5 shadow-raised">
            <button onClick={() => { setMenuOpen(false); setRenaming(true); }} className={menuItem}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Rename
            </button>
            <button onClick={handleStar} className={menuItem}>
              <Star className="h-3.5 w-3.5" aria-hidden="true" /> {chat.starred ? 'Unstar' : 'Star'}
            </button>
            <button onClick={() => { setMenuOpen(false); setShareOpen(true); }} className={menuItem}>
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" /> Share…
            </button>
            <button onClick={() => { setMenuOpen(false); setMoveOpen(true); }} className={menuItem}>
              <FolderInput className="h-3.5 w-3.5" aria-hidden="true" /> Move to project…
            </button>
            <div className="my-1 border-t border-line" />
            <button onClick={handleDelete} className={clsx(menuItem, 'text-red-400')}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
            </button>
          </div>
        )}
      </div>

      {shareOpen && <ShareChatDialog open onClose={() => setShareOpen(false)} chatId={chatId} />}
      {moveOpen && (
        <MoveToProjectDialog open onClose={() => setMoveOpen(false)} chatId={chatId} currentProjectId={chat.project_id} />
      )}
    </div>
  );
}
