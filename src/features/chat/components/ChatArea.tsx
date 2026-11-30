import { isServerMessageId } from '../streamErrors';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { MessageBubble } from './MessageBubble';
import type { RegenerateTarget } from './MessageActions';
import { TypingIndicator } from './TypingIndicator';
import { ContextNotice } from './ContextNotice';
import { Spinner } from '../../../components/ui/Spinner';
import { useLazyGetChatQuery } from '../chatApi';
import { prependMessages } from '../chatSlice';
import { showToast } from '../../../app/uiSlice';
import { MESSAGE_PARAM } from '../searchTarget';

const PAGE_SIZE = 50;
// Fetch the next page a little before the user hits the physical top, so
// there's no visible stall while the request is in flight.
const LOAD_MORE_THRESHOLD_PX = 200;
// U08: within this distance of the bottom counts as "at the latest", and following resumes.
const AT_BOTTOM_PX = 8;
// Search (phase4.md §1) opens a message that may be far back: page at most this far for it.
const MAX_TARGET_PAGES = 20;
const HIGHLIGHT_MS = 4_000;

export function ChatArea() {
  const { chatId }   = useParams<{ chatId: string }>();
  const dispatch      = useAppDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const messages       = useAppSelector((s) => s.chat.activeMessages);
  const hasMoreMessages = useAppSelector((s) => s.chat.hasMoreMessages);
  const isStreaming    = useAppSelector((s) => s.streaming.isStreaming);
  const current         = useAppSelector((s) => s.streaming.currentContent);
  const thinking         = useAppSelector((s) => s.streaming.thinkingContent);
  const streamChatId     = useAppSelector((s) => s.streaming.chatId);
  const activeChatId     = useAppSelector((s) => s.chat.activeChatId);
  const editRequest      = useAppSelector((s) => s.ui.editRequest);
  // The reply being written belongs to one chat; don't draw it under another one.
  const showLiveReply    = isStreaming && (!streamChatId || streamChatId === activeChatId);

  // Per row: the user message a reply answers (the regenerate PATCH target) and how
  // many messages follow the reply. Recomputed only when the transcript changes, not
  // per streamed token, so the memoised bubbles keep stable props.
  const regenerateTargets = useMemo(() => {
    const targets: (RegenerateTarget | null)[] = [];
    let lastUser: (typeof messages)[number] | null = null;
    messages.forEach((m, i) => {
      if (m.role === 'user') {
        lastUser = m;
        targets.push(null);
        return;
      }
      targets.push(lastUser ? {
        userMessageId: lastUser._id ?? lastUser.id,
        userContent:   lastUser.content,
        laterCount:    messages.length - 1 - i,
      } : null);
    });
    return targets;
  }, [messages]);

  const parentRef = useRef<HTMLDivElement>(null);
  const [triggerGetChat, { isFetching: isLoadingOlder }] = useLazyGetChatQuery();

  // Set right before a "load older" request is fired, consumed in the layout
  // effect below once the prepended messages have grown the DOM — that's what
  // lets us restore the exact same reading position instead of the browser
  // jumping the user to whatever is now at scrollTop:0.
  const pendingAnchorRef = useRef<{ scrollTop: number; scrollHeight: number } | null>(null);
  const prevCountRef = useRef(0);

  // ── U08: follow the reply only while the reader is at the bottom ────────────────
  // `stuck` = the view follows new text. Scrolling up (wheel, touch, keys, scrollbar)
  // releases it; reaching the bottom again, or "Jump to latest", re-attaches it.
  const stuckRef = useRef(true);
  const [stuck, setStuckState] = useState(true);
  // While the reader is away from the bottom, the content never gets shorter under them:
  // when the live reply settles into the list its row starts at an estimated height, and
  // without this floor the browser would clamp the scroll to the new bottom.
  const [floor, setFloor] = useState(0);
  const setStuck = useCallback((v: boolean) => {
    if (stuckRef.current === v) return;
    stuckRef.current = v;
    setStuckState(v);
    setFloor(v ? 0 : parentRef.current?.scrollHeight ?? 0);
  }, []);
  // True while a scroll we started is landing, so its scroll events don't read as the user's.
  const programmaticRef = useRef(false);
  // When the reader last scrolled, dragged, swiped or pressed a key here. Only their own
  // move to the bottom resumes following, never the content changing size under them.
  const lastInputRef = useRef(0);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = parentRef.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight <= 1) return;
    programmaticRef.current = true;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // ── Search target (phase4.md §1): open a chat at a message and highlight it ─────
  const targetId = searchParams.get(MESSAGE_PARAM);
  const targetRef = useRef<string | null>(targetId);
  targetRef.current = targetId;
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const targetPagesRef = useRef(0);

  const rowVirtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 96,
    overscan: 6,
    getItemKey: (index) => messages[index]?._id ?? messages[index]?.id ?? index,
  });
  // The virtualizer keeps the view still when a row above it changes height (older pages,
  // late-measured bubbles). The last row is the exception: it is the reply that just
  // settled out of the live indicator, and the reader may be partway down it. Nudging the
  // scroll by its growth would carry them off the text they are reading (U08).
  rowVirtualizer.shouldAdjustScrollPositionOnItemSizeChange = (item, _delta, instance) => (
    item.index !== instance.options.count - 1 && item.start < (instance.scrollOffset ?? 0)
  );

  const loadOlder = useCallback(() => {
    const el = parentRef.current;
    if (!chatId || !hasMoreMessages || isLoadingOlder || messages.length === 0 || !el) return;

    const oldest = messages[0];
    const beforeId = oldest._id ?? oldest.id;
    if (!beforeId) return;

    pendingAnchorRef.current = { scrollTop: el.scrollTop, scrollHeight: el.scrollHeight };

    triggerGetChat({ id: chatId, before_id: beforeId, limit: PAGE_SIZE })
      .unwrap()
      .then((res) => {
        dispatch(prependMessages({ messages: res.messages, has_more: res.has_more }));
      })
      .catch(() => {
        pendingAnchorRef.current = null;
        dispatch(showToast({ message: 'Failed to load older messages', type: 'error' }));
      });
  }, [chatId, hasMoreMessages, isLoadingOlder, messages, triggerGetChat, dispatch]);

  const handleScroll = useCallback(() => {
    const el = parentRef.current;
    if (!el) return;
    if (el.scrollTop < LOAD_MORE_THRESHOLD_PX) loadOlder();
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const byReader = Date.now() - lastInputRef.current < 1_500;
    if (distance <= AT_BOTTOM_PX) {
      programmaticRef.current = false;
      if (byReader || stuckRef.current) setStuck(true);
    } else if (!programmaticRef.current && byReader) {
      setStuck(false);
    }
  }, [loadOlder, setStuck]);

  // Any direct input means the reader is steering: their scroll events count from here.
  const userInput = useCallback(() => {
    programmaticRef.current = false;
    lastInputRef.current = Date.now();
  }, []);
  const handleWheel = useCallback((e: React.WheelEvent) => {
    userInput();
    if (e.deltaY < 0) setStuck(false);
  }, [setStuck, userInput]);

  // Reconciles the transcript growing for one of two reasons:
  //  - an older page was prepended above the viewport -> hold the reading position
  //  - initial load / a new message appended at the tail -> jump/scroll to the latest,
  //    unless the reader has scrolled up (U08) or a search result is being opened
  useLayoutEffect(() => {
    const el = parentRef.current;
    const prevCount = prevCountRef.current;
    prevCountRef.current = messages.length;
    if (!el || messages.length === 0 || messages.length === prevCount) return;

    if (pendingAnchorRef.current) {
      const { scrollTop, scrollHeight } = pendingAnchorRef.current;
      pendingAnchorRef.current = null;
      programmaticRef.current = true;
      el.scrollTop = scrollTop + (el.scrollHeight - scrollHeight);
      return;
    }
    if (targetRef.current) return;

    // The reader's own send (still optimistic, a client id) always brings them down to
    // it. A user message that arrives from a re-read of the chat is not a new send.
    const last = messages[messages.length - 1];
    const ownSend = last?.role === 'user' && !isServerMessageId(last._id ?? last.id);
    if (prevCount !== 0 && !ownSend && !stuckRef.current) return;
    setStuck(true);
    programmaticRef.current = true;
    rowVirtualizer.scrollToIndex(messages.length - 1, {
      align: 'end',
      behavior: prevCount === 0 ? 'auto' : 'smooth',
    });
  }, [messages, rowVirtualizer, setStuck]);

  // U08: the reply grows (live tokens or durable polling) -> follow it while stuck.
  useLayoutEffect(() => {
    if (!showLiveReply || !stuckRef.current || targetRef.current) return;
    scrollToBottom();
  }, [current, thinking, showLiveReply, scrollToBottom]);

  // A new chat starts at the bottom, following.
  useEffect(() => {
    stuckRef.current = true;
    setStuckState(true);
    setFloor(0);
    targetPagesRef.current = 0;
  }, [chatId]);

  // Open-and-highlight: find the message (paging back if needed), centre it, ring it.
  useEffect(() => {
    if (!targetId || !chatId || activeChatId !== chatId || messages.length === 0) return;
    const idx = messages.findIndex((m) => (m._id ?? m.id) === targetId || m.id === targetId);
    const clearTarget = () => {
      const next = new URLSearchParams(searchParams);
      next.delete(MESSAGE_PARAM);
      setSearchParams(next, { replace: true });
    };
    if (idx >= 0) {
      setStuck(false);
      programmaticRef.current = true;
      rowVirtualizer.scrollToIndex(idx, { align: 'center' });
      setHighlightId(targetId);
      clearTarget();
      return;
    }
    if (!hasMoreMessages || targetPagesRef.current >= MAX_TARGET_PAGES) {
      dispatch(showToast({ message: "Couldn't find that message in this chat. It may have been deleted.", type: 'info' }));
      clearTarget();
      return;
    }
    if (isLoadingOlder) return;
    targetPagesRef.current += 1;
    loadOlder();
  }, [targetId, chatId, activeChatId, messages, hasMoreMessages, isLoadingOlder, loadOlder, rowVirtualizer,
    searchParams, setSearchParams, setStuck, dispatch]);

  useEffect(() => {
    if (!highlightId) return;
    const t = window.setTimeout(() => setHighlightId(null), HIGHLIGHT_MS);
    return () => window.clearTimeout(t);
  }, [highlightId]);

  // U05: the message the Up-arrow shortcut opens must be on screen to open its editor.
  useEffect(() => {
    if (!editRequest) return;
    const idx = messages.findIndex((m) => (m._id ?? m.id) === editRequest);
    if (idx < 0) return;
    programmaticRef.current = true;
    rowVirtualizer.scrollToIndex(idx, { align: 'auto' });
  }, [editRequest, messages, rowVirtualizer]);

  const jumpToLatest = () => {
    setStuck(true);
    scrollToBottom(true);
  };

  const virtualItems = rowVirtualizer.getVirtualItems();
  const lastIndex = messages.length - 1;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={parentRef}
        onScroll={handleScroll}
        onWheel={handleWheel}
        onTouchStart={userInput}
        onKeyDown={userInput}
        onPointerDown={userInput}
        data-testid="chat-scroll"
        data-following={stuck}
        className="flex-1 overflow-y-auto px-4 pb-4 pt-7 sm:px-6 [overflow-anchor:none]"
      >
        <div className="mx-auto max-w-3xl" style={floor ? { minHeight: floor - 44 } : undefined}>
          {isLoadingOlder && (
            <div className="flex justify-center py-3">
              <Spinner className="h-5 w-5" />
            </div>
          )}

          <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative' }}>
            {virtualItems.map((virtualRow) => {
              const msg = messages[virtualRow.index];
              if (!msg) return null;
              const id = msg._id ?? msg.id;
              return (
                <div
                  key={virtualRow.key}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  <MessageBubble
                    message={msg}
                    regenerate={regenerateTargets[virtualRow.index]}
                    highlighted={highlightId !== null && id === highlightId}
                  />
                  {/* G03: under the latest reply only, and not while the next one is written. */}
                  {virtualRow.index === lastIndex && !showLiveReply && <ContextNotice message={msg} />}
                </div>
              );
            })}
          </div>

          {showLiveReply && (
            <TypingIndicator content={current} thinking={thinking} />
          )}
        </div>
      </div>

      {!stuck && (messages.length > 0 || showLiveReply) && (
        <button
          type="button"
          onClick={jumpToLatest}
          data-testid="jump-to-latest"
          className="absolute bottom-3 left-1/2 flex min-h-11 -translate-x-1/2 items-center gap-1.5 rounded-full border border-line-strong bg-raised px-4 text-xs font-medium text-fg shadow-raised hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:min-h-11"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          Jump to latest
        </button>
      )}
    </div>
  );
}
