import type { AppDispatch, RootState } from '../../app/store';
import type { ChatDetail, Message } from '../../types/chat.types';
import { chatApi } from './chatApi';
import { settingsApi } from '../settings/settingsApi';
import { updateUser } from '../auth/authSlice';
import { setStreamError, upsertMessage } from './chatSlice';
import {
  beginPolling, resetStream, setRoutedModel, setStreamSnapshot, type PollReason,
} from './streamingSlice';
import { errorCopy, isServerMessageId, RETRYABLE } from './streamErrors';

/**
 * Durable replies (F001 / F037 / U07, contract phase2.md §1): when the SSE stream is gone
 * but the reply is still being written server-side, poll `GET /api/chats/{id}` every 2s
 * and render the saved content as it grows, until the reply's `status` leaves
 * 'streaming' (done, stopped or error).
 *
 * Started by useChat when a live stream drops, when Stop's grace period runs out, or on
 * 409 REPLY_IN_PROGRESS; and by ChatPage when a chat is opened (or the tab reloaded)
 * while its last reply is still 'streaming'. One poll per tab, like the live stream:
 * the streaming slice drives the typing indicator and the Stop button for both.
 */

const POLL_INTERVAL_MS = 2_000;
/** After Stop, look again sooner than the interval: the server ends the reply within about 1s. */
const AFTER_STOP_MS = 1_000;
// Polls that find no reply to follow before giving up. Only reachable without an
// assistant message id: a server that ignored `durable` saves a stopped reply ~3s after
// the connection closes, so 5 polls (10s) is plenty.
const MAX_MISSES = 5;
// Only the tail matters; a small page keeps each poll cheap and off ChatPage's cache entry
// (a different query arg), so the settled transcript isn't re-rendered every 2s.
const POLL_PAGE = 4;

interface Poll {
  chatId:             string;
  assistantMessageId: string | null;
  timer:              ReturnType<typeof setTimeout> | null;
  cancelled:          boolean;
  misses:             number;
}

let current: Poll | null = null;
// Replies this tab has already followed to the end. A transcript read that still says
// 'streaming' for one of them (a lagging read) must not start the same poll again.
const settled = new Set<string>();

type GetState = () => RootState;

export function isPollingChat(chatId: string | null | undefined): boolean {
  return !!chatId && current?.chatId === chatId;
}

/** True when this tab already saw that reply finish (see `settled`). */
export function wasSettled(assistantMessageId: string): boolean {
  return settled.has(assistantMessageId);
}

export function startReplyPolling(
  dispatch: AppDispatch,
  getState: GetState,
  opts: { chatId: string; assistantMessageId: string | null; reason: PollReason },
): void {
  stopReplyPolling();
  dispatch(beginPolling(opts));
  const poll: Poll = {
    chatId: opts.chatId, assistantMessageId: opts.assistantMessageId, timer: null, cancelled: false, misses: 0,
  };
  current = poll;
  // A dropped connection may have missed the last ~1.5s of saved text: look straight away.
  void tick(poll, dispatch, getState);
}

/** Leaves the reply to the server (the chat was closed). Opening it again resumes. */
export function stopReplyPolling(): void {
  if (!current) return;
  current.cancelled = true;
  if (current.timer) clearTimeout(current.timer);
  current = null;
}

/** Stop was accepted: check again shortly instead of waiting out the interval. */
export function pollSoon(dispatch: AppDispatch, getState: GetState): void {
  const poll = current;
  if (!poll) return;
  if (poll.timer) clearTimeout(poll.timer);
  poll.timer = setTimeout(() => tick(poll, dispatch, getState), AFTER_STOP_MS);
}

/** Asks the server to stop the reply. True when the request was accepted (even if nothing was streaming). */
export async function requestStop(dispatch: AppDispatch, chatId: string, assistantMessageId: string | null): Promise<boolean> {
  try {
    await dispatch(chatApi.endpoints.stopReply.initiate({ chatId, assistantMessageId })).unwrap();
    return true;
  } catch {
    return false;
  }
}

/** Re-reads the balance so the credit pill matches what the finished reply cost. */
export function refreshCreditBalance(dispatch: AppDispatch): void {
  dispatch(settingsApi.endpoints.getCredits.initiate(undefined, { subscribe: false, forceRefetch: true }))
    .unwrap()
    .then((c) => { dispatch(updateUser({ credit_balance: c.balance })); })
    .catch(() => { /* the pill keeps its last value */ });
}

function followed(poll: Poll, messages: Message[]): Message | undefined {
  if (poll.assistantMessageId) {
    return messages.find((m) => (m._id ?? m.id) === poll.assistantMessageId || m.id === poll.assistantMessageId);
  }
  const streaming = [...messages].reverse().find((m) => m.role === 'assistant' && m.status === 'streaming');
  if (streaming) return streaming;
  // No id (an older server): the reply is the tail once it has been saved.
  const last = messages[messages.length - 1];
  return last?.role === 'assistant' ? last : undefined;
}

async function tick(poll: Poll, dispatch: AppDispatch, getState: GetState): Promise<void> {
  if (poll.cancelled) return;
  poll.timer = null;

  let detail: ChatDetail | null = null;
  try {
    detail = await dispatch(chatApi.endpoints.getChat.initiate(
      { id: poll.chatId, limit: POLL_PAGE }, { subscribe: false, forceRefetch: true },
    )).unwrap();
  } catch (err) {
    const status = (err as { status?: unknown }).status;
    // The chat is gone or not ours: nothing left to follow.
    if (status === 404 || status === 403) { finish(poll, dispatch, getState, null, []); return; }
    // Offline or a server hiccup: keep trying. The banner stays up meanwhile.
  }
  if (poll.cancelled) return;

  if (detail) {
    const reply = followed(poll, detail.messages);
    if (reply && reply.status === 'streaming') {
      poll.assistantMessageId ??= reply._id ?? reply.id;
      dispatch(setStreamSnapshot({ content: reply.content ?? '', thinking: reply.thinking_content ?? '' }));
      const routed = getState().streaming.routedModel;
      if (reply.model && routed?.model !== reply.model) {
        dispatch(setRoutedModel({
          model:           reply.model,
          model_name:      reply.model_name ?? reply.model,
          question_type:   reply.question_type ?? null,
          requested_model: reply.requested_model ?? null,
          route_reason:    reply.route_reason ?? null,
        }));
      }
    } else if (reply) {
      finish(poll, dispatch, getState, reply, detail.messages);
      return;
    } else if (++poll.misses >= MAX_MISSES) {
      finish(poll, dispatch, getState, null, detail.messages);
      return;
    }
  }

  poll.timer = setTimeout(() => tick(poll, dispatch, getState), POLL_INTERVAL_MS);
}

function finish(poll: Poll, dispatch: AppDispatch, getState: GetState, reply: Message | null, messages: Message[]): void {
  poll.cancelled = true;
  if (current === poll) current = null;
  if (reply) settled.add(reply._id ?? reply.id);

  // Settle the finished reply into the transcript before the typing indicator goes, so
  // it doesn't blink out while the refetch below is in flight.
  if (reply && getState().chat.activeChatId === poll.chatId) dispatch(upsertMessage(reply));
  dispatch(resetStream());

  if (reply?.status === 'error') {
    const code = reply.error_code ?? 'PROVIDER_ERROR';
    const idx  = messages.indexOf(reply);
    const user = messages.slice(0, Math.max(idx, 0)).reverse().find((m) => m.role === 'user');
    const userId = user?._id ?? user?.id;
    dispatch(setStreamError({
      code,
      message: errorCopy(code),
      chatId:  poll.chatId,
      retryAt: null,
      // The reply is saved (as an error), so "Try again" regenerates it rather than resending.
      retry:   RETRYABLE.has(code) && user && isServerMessageId(userId)
        ? { kind: 'regenerate', userMessageId: userId, content: user.content, clientMessageId: crypto.randomUUID() }
        : null,
    }));
  }

  dispatch(chatApi.util.invalidateTags([{ type: 'Chat', id: poll.chatId }, { type: 'Chat', id: 'LIST' }]));
  dispatch(settingsApi.util.invalidateTags(['Credits']));
  refreshCreditBalance(dispatch);
}
