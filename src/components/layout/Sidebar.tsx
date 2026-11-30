import { useEffect, useRef, useState, useMemo, type KeyboardEvent, type MouseEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Search, FolderKanban, X, WifiOff, SquarePen, BookOpen, PanelLeft } from 'lucide-react';
import { clsx } from 'clsx';
import { useAppDispatch, useAppSelector } from '../../app/hooks';
import { requestPromptLibrary, setSidebarOpen } from '../../app/uiSlice';
import { useGetChatsQuery } from '../../features/chat/chatApi';
import { ProjectSidebarSection } from '../../features/projects/components/ProjectSidebarSection';
import { BrandMark } from '../BrandLogo';
import { SidebarChatItem } from './SidebarChatItem';
import { SidebarFooter } from './SidebarFooter';
import { groupChats } from './chatGroups';
import { focusSidebarToggle } from './sidebarFocus';
import { NARROW_QUERY, useMediaQuery } from '../../hooks/useMediaQuery';
import { isMacLike } from '../../features/shortcuts/shortcuts';
import {
  ChatSearchResults, SEARCH_DEBOUNCE_MS, SEARCH_MAX_CHARS, SEARCH_MIN_CHARS,
} from '../../features/chat/components/ChatSearchResults';

/** A sidebar row: 44px tall, icon, label, optional key hint (contract phase6.md §2, §3). */
export const sidebarRow =
  'flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-sm text-fg transition-colors ' +
  'hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500';

/** Pages whose composer can open the prompt library in place. */
const COMPOSER_PAGE = /^\/(chat\/[^/]+|projects\/[^/]+\/new)$/;

function KeyHint({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="shrink-0 text-xs text-fg-muted [@media(pointer:coarse)]:hidden">
      {children}
    </span>
  );
}

export function Sidebar() {
  const location     = useLocation();
  const dispatch     = useAppDispatch();
  const open         = useAppSelector((s) => s.ui.sidebarOpen);
  const user         = useAppSelector((s) => s.auth.user);
  const activeChatId = useAppSelector((s) => s.chat.activeChatId);
  const isOnline     = useAppSelector((s) => s.ui.isOnline);
  const focusRequest = useAppSelector((s) => s.ui.searchFocusRequest);
  const narrow       = useMediaQuery(NARROW_QUERY);
  const searchRef    = useRef<HTMLInputElement>(null);
  const closeRef     = useRef<HTMLButtonElement>(null);
  const [search, setSearch] = useState('');
  const mod = isMacLike() ? '⌘' : 'Ctrl';

  // U05: Ctrl/Cmd+K opens the sidebar (if closed) and puts the cursor in search.
  useEffect(() => {
    if (focusRequest === 0) return;
    searchRef.current?.focus();
    searchRef.current?.select();
  }, [focusRequest]);

  // Phone drawer: opening it moves focus in (unless Ctrl+K is taking it to search).
  const openedBySearch = useRef(focusRequest);
  useEffect(() => {
    if (!open || !narrow) return;
    if (openedBySearch.current !== focusRequest) { openedBySearch.current = focusRequest; return; }
    closeRef.current?.focus();
  }, [open, narrow, focusRequest]);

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
  const groups = useMemo(() => groupChats(chats), [chats]);

  const close = (returnFocus = false) => {
    dispatch(setSidebarOpen(false));
    if (returnFocus) focusSidebarToggle();
  };
  const closeOnPhone = () => { if (narrow) close(); };

  // On a phone, following any link in the drawer closes it.
  const onClick = (e: MouseEvent<HTMLElement>) => {
    if (narrow && (e.target as HTMLElement).closest('a')) close();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && narrow && open && !e.defaultPrevented) {
      e.preventDefault();
      close(true);
    }
  };

  const onComposerPage = COMPOSER_PAGE.test(location.pathname);
  const projectsActive = location.pathname.startsWith('/projects') && !onComposerPage;

  return (
    <>
      {narrow && open && (
        <div
          aria-hidden="true"
          data-testid="sidebar-backdrop"
          onClick={() => close(true)}
          className="fixed inset-0 z-30 bg-[var(--color-backdrop)]"
        />
      )}
      <aside
        id="app-sidebar"
        aria-label="Sidebar"
        data-open={open}
        onClick={onClick}
        onKeyDown={onKeyDown}
        className={clsx(
          'flex h-full min-h-0 flex-col bg-surface-1 transition-[width,transform] duration-200 motion-reduce:transition-none',
          narrow
            ? clsx('fixed inset-y-0 left-0 z-40 w-[min(318px,85vw)] shadow-raised', open ? 'translate-x-0' : 'invisible -translate-x-full')
            : clsx('shrink-0 border-r border-line', open ? 'w-[260px]' : 'invisible w-0 overflow-hidden border-0'),
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col px-2.5 pt-3">
          {/* Header: logo + name, collapse */}
          <div className="flex items-center justify-between px-1.5 pb-3">
            <Link
              to="/"
              className="flex min-h-11 items-center gap-2.5 rounded-[10px] text-base font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
            >
              <BrandMark size="md" className="rounded-full" />
              PotatoChat
            </Link>
            <button
              ref={closeRef}
              type="button"
              onClick={() => close(true)}
              aria-label="Close sidebar"
              title="Close sidebar"
              aria-controls="app-sidebar"
              aria-expanded={open}
              className="flex h-11 w-11 items-center justify-center rounded-[10px] text-fg-secondary hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
            >
              <PanelLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex shrink-0 flex-col gap-0.5">
            <Link to="/chat/new" aria-keyshortcuts={isMacLike() ? 'Meta+Shift+O' : 'Control+Shift+O'} className={sidebarRow}>
              <SquarePen className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="flex-1">New chat</span>
              <KeyHint>{`${mod} ⇧ O`}</KeyHint>
            </Link>

            <div role="search" className={clsx(sidebarRow, 'cursor-text focus-within:ring-2 focus-within:ring-potato-500')} onClick={() => searchRef.current?.focus()}>
              <Search className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape' && search) { e.preventDefault(); setSearch(''); } }}
                placeholder="Search chats"
                aria-label="Search chats and messages"
                aria-keyshortcuts={isMacLike() ? 'Meta+K' : 'Control+K'}
                maxLength={SEARCH_MAX_CHARS}
                data-testid="sidebar-search"
                className="min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-fg placeholder:opacity-100 focus:outline-none focus:placeholder:text-fg-muted [&::-webkit-search-cancel-button]:hidden"
              />
              {search ? (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setSearch(''); searchRef.current?.focus(); }}
                  aria-label="Clear search"
                  title="Clear search"
                  className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-fg-secondary hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : <KeyHint>{`${mod} K`}</KeyHint>}
            </div>
            {!isOnline && search.trim().length >= SEARCH_MIN_CHARS && (
              <p className="flex items-center gap-1.5 px-3 pb-1 text-xs text-fg-secondary" data-testid="search-offline">
                <WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" /> Offline: matching chat titles only.
              </p>
            )}
          </div>

          {/* Everything below search scrolls together, so a long project list never hides the chats. */}
          <div className="-mx-2.5 mt-0.5 min-h-0 flex-1 overflow-y-auto px-2.5 pb-2">
          <div className="flex flex-col gap-0.5">
            <Link
              to="/projects"
              aria-current={location.pathname === '/projects' ? 'page' : undefined}
              className={clsx(sidebarRow, projectsActive && 'bg-selected hover:bg-selected')}
            >
              <FolderKanban className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="flex-1">Projects</span>
            </Link>
            <ProjectSidebarSection />

            {/* Opens the composer's prompt panel: in place on a page with a composer, else on a
                new chat. Its own href, so it never doubles as a link to the open chat. */}
            <Link
              to="/chat/new#prompt-library"
              onClick={(e) => {
                dispatch(requestPromptLibrary(true));
                if (onComposerPage) e.preventDefault();
                closeOnPhone();
              }}
              className={sidebarRow}
            >
              <BookOpen className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="flex-1">Prompt library</span>
            </Link>
          </div>

          {/* Chat list */}
          <nav aria-label="Chats" className="mt-2">
            {serverSearch ? <ChatSearchResults q={query} onOpen={closeOnPhone} /> : (<>
              {groups.map((g) => (
                <section key={g.key} aria-labelledby={`chat-group-${g.key}`}>
                  <h2 id={`chat-group-${g.key}`} className="px-3 pb-1.5 pt-4 text-xs font-semibold text-fg-muted">
                    {g.label}
                  </h2>
                  <ul className="flex flex-col gap-0.5">
                    {g.chats.map((c) => (
                      <li key={c.id ?? c._id}>
                        <SidebarChatItem chat={c} active={(c.id ?? c._id) === activeChatId} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {chats.length === 0 && search && (
                <p className="mt-4 px-3 text-xs text-fg-secondary">No chats matching &ldquo;{search}&rdquo;</p>
              )}
            </>)}
          </nav>
          </div>
        </div>

        <SidebarFooter user={user} />
      </aside>
    </>
  );
}
