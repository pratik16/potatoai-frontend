import { useEffect, useRef, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, ChevronLeft, Star, FolderKanban, X, WifiOff } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { clsx } from 'clsx';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { setSidebarOpen } from '../../app/uiSlice';
import { useGetChatsQuery } from '../../features/chat/chatApi';
import { ProjectSidebarSection } from '../../features/projects/components/ProjectSidebarSection';
import { BrandLogo } from '../BrandLogo';
import { SidebarChatItem } from './SidebarChatItem';
import { SidebarFooter } from './SidebarFooter';
import {
  ChatSearchResults, SEARCH_DEBOUNCE_MS, SEARCH_MAX_CHARS, SEARCH_MIN_CHARS,
} from '../../features/chat/components/ChatSearchResults';

export function Sidebar() {
  const location     = useLocation();
  const dispatch     = useAppDispatch();
  const open         = useAppSelector((s) => s.ui.sidebarOpen);
  const user         = useAppSelector((s) => s.auth.user);
  const activeChatId = useAppSelector((s) => s.chat.activeChatId);
  const isOnline     = useAppSelector((s) => s.ui.isOnline);
  const focusRequest = useAppSelector((s) => s.ui.searchFocusRequest);
  const searchRef    = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  // U05: Ctrl/Cmd+K opens the sidebar (if closed) and puts the cursor in search.
  useEffect(() => {
    if (focusRequest === 0) return;
    searchRef.current?.focus();
    searchRef.current?.select();
  }, [focusRequest]);
  // F003 (phase4.md §1): the server is asked 300ms after typing stops, from 2 characters.
  const [query, setQuery] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [search]);
  const serverSearch = isOnline && query.length >= SEARCH_MIN_CHARS;

  const { data: allChats = [] } = useGetChatsQuery();

  // Under 2 characters, or offline: filter the loaded titles here.
  const chats = useMemo(() => {
    const unscoped = allChats.filter((c) => !c.project_id);
    const term = search.trim().toLowerCase();
    if (!term) return unscoped;
    return unscoped.filter((c) => (c.title || '').toLowerCase().includes(term));
  }, [allChats, search]);
  const closeOnPhone = () => { if (window.innerWidth < 768) dispatch(setSidebarOpen(false)); };

  const starred   = chats.filter((c) => c.starred);
  const today     = chats.filter((c) => !c.starred && c.last_message_at && isToday(c.last_message_at));
  const yesterday = chats.filter((c) => !c.starred && c.last_message_at && isYesterday(c.last_message_at));
  const older     = chats.filter((c) => !c.starred && (!c.last_message_at || (!isToday(c.last_message_at) && !isYesterday(c.last_message_at))));

  return (
    <aside className={clsx(
      'flex h-full min-h-0 flex-col border-r border-surface-3 bg-surface-1 transition-all duration-200',
      open ? 'w-64' : 'w-0 overflow-hidden border-0',
    )}>
      {/* Header */}
      <div className="flex items-center justify-between p-3">
        <Link to="/" className="flex items-center gap-2">
          <BrandLogo size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => dispatch(setSidebarOpen(false))}
          aria-label="Close sidebar"
          title="Close sidebar"
          className="rounded text-gray-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* New Chat */}
      <div className="shrink-0 px-2 pb-2">
        <Link to="/chat/new" className="sidebar-new-chat-btn flex w-full items-center gap-2 rounded-lg bg-potato-600 px-3 py-2 text-sm font-medium text-white hover:bg-potato-700">
          <Plus className="h-4 w-4" /> New chat
        </Link>
      </div>

      {/* Projects — always visible (ChatGPT-style) */}
      <div className="shrink-0 border-b border-surface-3 px-2 pb-2">
        <Link
          to="/projects"
          className={clsx(
            'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            location.pathname.startsWith('/projects')
              ? 'bg-surface-2 text-white'
              : 'text-gray-300 hover:bg-surface-2 hover:text-white',
          )}
        >
          <FolderKanban className="h-4 w-4 shrink-0 text-potato-400" />
          Projects
        </Link>
        <ProjectSidebarSection />
      </div>

      {/* Search */}
      <div className="shrink-0 px-2 pb-2">
        <div role="search" className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-gray-500 focus-within:ring-2 focus-within:ring-potato-500">
          <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setSearch(''); }}
            placeholder="Search chats and messages"
            aria-label="Search chats and messages"
            maxLength={SEARCH_MAX_CHARS}
            data-testid="sidebar-search"
            className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder-gray-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              title="Clear search"
              className="rounded text-gray-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        {!isOnline && search.trim().length >= SEARCH_MIN_CHARS && (
          <p className="mt-1 flex items-center gap-1.5 px-1 text-xs text-gray-500" data-testid="search-offline">
            <WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" /> Offline: matching chat titles only.
          </p>
        )}
      </div>

      {/* Chat list */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2">
        {serverSearch ? <ChatSearchResults q={query} onOpen={closeOnPhone} /> : (<>
        {starred.length > 0 && (
          <>
            <p className="mb-1 mt-2 flex items-center gap-1 px-1 text-xs font-semibold uppercase tracking-widest text-gray-600">
              <Star className="h-3 w-3" /> Starred
            </p>
            {starred.map((c) => <SidebarChatItem key={c.id ?? c._id} chat={c} active={(c.id ?? c._id) === activeChatId} />)}
          </>
        )}
        {today.length > 0 && (
          <>
            <p className="mb-1 mt-2 px-1 text-xs font-semibold uppercase tracking-widest text-gray-600">Today</p>
            {today.map((c) => <SidebarChatItem key={c.id ?? c._id} chat={c} active={(c.id ?? c._id) === activeChatId} />)}
          </>
        )}
        {yesterday.length > 0 && (
          <>
            <p className="mb-1 mt-2 px-1 text-xs font-semibold uppercase tracking-widest text-gray-600">Yesterday</p>
            {yesterday.map((c) => <SidebarChatItem key={c.id ?? c._id} chat={c} active={(c.id ?? c._id) === activeChatId} />)}
          </>
        )}
        {older.length > 0 && (
          <>
            <p className="mb-1 mt-2 px-1 text-xs font-semibold uppercase tracking-widest text-gray-600">Older</p>
            {older.map((c) => <SidebarChatItem key={c.id ?? c._id} chat={c} active={(c.id ?? c._id) === activeChatId} />)}
          </>
        )}
        {chats.length === 0 && search && (
          <p className="mt-4 px-2 text-xs text-gray-600">No chats matching &ldquo;{search}&rdquo;</p>
        )}
        </>)}
      </div>

      <SidebarFooter user={user} />
    </aside>
  );
}

function isToday(dateStr: string): boolean {
  return new Date(dateStr).toDateString() === new Date().toDateString();
}
function isYesterday(dateStr: string): boolean {
  const y = new Date(); y.setDate(y.getDate() - 1);
  return new Date(dateStr).toDateString() === y.toDateString();
}
