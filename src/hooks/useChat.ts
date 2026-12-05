import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from 'react-redux';
import type { AppDispatch, RootState } from '../app/store';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import {
  startStream, setStreamChat, streamStarted, appendToken, appendThinking, updateArtifact, setRoutedModel,
  setStopping, stopStream, resetStream, type PollReason,
} from '../features/chat/streamingSlice';
import {
  addMessage, prependChat, setActiveChat, updateMessageById, setOutOfCredits, setStreamError,
  setMessages, truncateAfter,
} from '../features/chat/chatSlice';
import { updateUser } from '../features/auth/authSlice';
import { showToast, requireEmailVerification } from '../app/uiSlice';
import { isEmailNotVerified } from '../features/auth/verification';
import { retryAfterSeconds, type ApiErrorBody } from '../utils/apiError';
import { chatApi } from '../features/chat/chatApi';
import { settingsApi } from '../features/settings/settingsApi';
import { errorCopy, RETRYABLE, isServerMessageId } from '../features/chat/streamErrors';
import { pollSoon, requestStop, startReplyPolling } from '../features/chat/replyPolling';
import { scheduleTitleRefresh } from '../features/chat/titleRefresh';
import { scheduleMemoryRefresh } from '../features/chat/memoryRefresh';
import type { Message, StreamRetry } from '../types/chat.types';

export { STREAM_ERRORS } from '../features/chat/streamErrors';
export { isServerMessageId };

const STREAM_TIMEOUT_MS = 30_000;
/** Contract phase2.md §1: after asking the server to stop, wait this long for the stream's own `done`. */
const STOP_GRACE_MS = 5_000;

const IMAGE_GAVE_UP = "The image didn't finish in time. Please try again.";
const IMAGE_FAILED  = "Couldn't generate that image. Please try again.";

export async function pollImageAsset(
  assetId: string,
  msgId: string,
  token: string,
  dispatch: AppDispatch,
  attempt = 0,
) {
  // Every exit from this function has to land on either an image or an error.
  // Returning silently leaves "Generating image…" spinning forever, which is
  // indistinguishable from a job that is merely slow.
  if (attempt > 30) {
    dispatch(updateMessageById({ id: msgId, update: { image_error: IMAGE_GAVE_UP } }));
    return;
  }
  await new Promise((r) => setTimeout(r, attempt === 0 ? 3000 : 4000));
  try {
    const res = await fetch(`/api/images/${assetId}/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      dispatch(updateMessageById({ id: msgId, update: { image_error: IMAGE_FAILED } }));
      return;
    }
    const data = await res.json();
    if (['done', 'SUCCEEDED', 'completed'].includes(data.status) && data.url) {
      dispatch(updateMessageById({ id: msgId, update: { image_url: data.url, image_error: null } }));
    } else if (['failed', 'FAILED', 'error'].includes(data.status)) {
      dispatch(updateMessageById({ id: msgId, update: { image_error: IMAGE_FAILED } }));
    } else {
      pollImageAsset(assetId, msgId, token, dispatch, attempt + 1);
    }
  } catch {
    pollImageAsset(assetId, msgId, token, dispatch, attempt + 1);
  }
}

/**
 * The SSE stream this tab is reading. One per tab, at module scope rather than a ref per
 * hook instance: the composer's Stop button and a reply's Regenerate button are different
 * useChat() callers, and Stop has to reach whichever of them started the stream.
 */
interface LiveTurn {
  controller: AbortController;
  /** Ends this connection; if the reply goes on server-side, polling takes over (finish()). */
  handOver:   (reason: PollReason) => void;
  /** The server accepted Stop: give the stream STOP_GRACE_MS to send `done`, then hand over. */
  awaitStop:  () => void;
  /** Set by the `started` frame: the reply is durable and outlives this connection. */
  durableId:  () => string | null;
}
let liveTurn: LiveTurn | null = null;

export interface SendOptions {
  /** Re-run an earlier send that failed (from the error notice), instead of starting a new turn. */
  retry?: Extract<StreamRetry, { kind: 'send' }>;
  /**
   * Send into this existing chat rather than the active one. Used right after an Edit
   * (F006) opens its new branch chat, before the active-chat selector has caught up.
   */
  chatId?: string;
}

export interface RegenerateRequest {
  /** The user message whose reply is replaced. Must be a saved (server) id. */
  userMessageId:    string;
  /** That user message's text; the PATCH resends it unchanged. */
  content:          string;
  /** Set only by "Try again", to repeat a failed regenerate as the same action. */
  clientMessageId?: string;
}

/** One streamed request: a new turn (POST) or a regenerated reply (PATCH). */
interface StreamTurn {
  chatId:     string;
  method:     'POST' | 'PATCH';
  url:        string;
  /** Built per attempt: the silent PROVIDER_ERROR retry sends it again. */
  makeBody:   () => { body: BodyInit; json: boolean };
  /** "Try again" for this turn. For a send, `persisted` is filled in from how far it got. */
  retry:      StreamRetry;
  /** The API refused the turn before the stream started: undo the optimistic transcript. */
  onRefused?: () => void;
  /** The stream delivered `done` (the reply is saved). `replyId` is the saved reply's id. */
  /** `memoryPending`: the done event's `memory_pending` (extraction queued), when the API sends it. */
  onDone?:    (replyId: string, done: { memoryPending?: boolean }) => void;
}

/** F011: messages under this many characters are never read for memory (phase4.md §5). */
const MEMORY_MIN_CHARS = 20;

/** Whether the background memory job may have looked at this turn (memory on, not temporary). */
function shouldCheckMemory(state: RootState, chatId: string, content: string, createdTemporary: boolean): boolean {
  if (createdTemporary || state.auth.user?.memory_enabled === false) return false;
  if (content.trim().length < MEMORY_MIN_CHARS) return false;
  return chatApi.endpoints.getChat.select({ id: chatId })(state).data?.temporary !== true;
}

export function useChat() {
  const dispatch      = useAppDispatch();
  const navigate      = useNavigate();
  const store         = useStore<RootState>();
  const token         = useAppSelector((s) => s.auth.token);
  const selectedModel = useAppSelector((s) => s.chat.selectedModel);
  const activeChatId  = useAppSelector((s) => s.chat.activeChatId);

  /**
   * Runs one turn's SSE stream: the idle timer, Stop, the silent PROVIDER_ERROR retry,
   * the `done` commit, every error path, and the hand-over to polling when the
   * connection ends before a durable reply does. The caller has already dispatched
   * startStream() and put its optimistic messages on screen.
   */
  const runTurn = useCallback(async (turn: StreamTurn) => {
    if (!token) return;
    const { chatId } = turn;

    // True once the API accepted the request (2xx) and the stream began. A send that
    // got that far has its user message saved server-side.
    let accepted = false;
    // From the `started` frame (contract phase2.md §1): the reply exists server-side and
    // keeps being written if this connection drops. Reset per attempt.
    let assistantMessageId: string | null = null;
    // The reply ended on this connection: a `done` frame, or a final `error` frame.
    let ended = false;
    // Set when this connection ends but the reply goes on: finish() starts polling.
    let handOverReason: PollReason | null = null;
    let stopTimer: ReturnType<typeof setTimeout> | undefined;

    // One place every failure lands, before the stream (HTTP error body) or mid-stream
    // (`error` SSE frame). Branches on `code` only — the copy is for display.
    const reportError = (code: string, apiMessage?: string, retryAfter: number | null = null) => {
      if (code === 'EMAIL_NOT_VERIFIED') {
        // Contract phase0b-auth.md §3: paid call from an unverified account.
        dispatch(requireEmailVerification({ email: null }));
        return;
      }
      if (code === 'INSUFFICIENT_CREDITS') {
        dispatch(setOutOfCredits(true));
        // The rejection means the server balance is lower than we think.
        dispatch(settingsApi.util.invalidateTags(['Credits']));
      }
      const retry: StreamRetry | null = !RETRYABLE.has(code)
        ? null
        : turn.retry.kind === 'send' ? { ...turn.retry, persisted: accepted } : turn.retry;
      dispatch(setStreamError({
        code,
        message: errorCopy(code, apiMessage),
        chatId,
        retryAt: retryAfter ? Date.now() + retryAfter * 1000 : null,
        retry,
      }));
    };

    const controller = new AbortController();
    const handOver = (reason: PollReason) => {
      if (handOverReason || ended) return;
      handOverReason = reason;
      controller.abort();
    };
    const live: LiveTurn = {
      controller,
      handOver,
      awaitStop: () => {
        clearTimeout(stopTimer);
        stopTimer = setTimeout(() => handOver('stopping'), STOP_GRACE_MS);
      },
      durableId: () => assistantMessageId,
    };
    liveTurn = live;

    // 30s without a byte. A durable reply is still being written, so read it by polling
    // instead; anything else is a timeout.
    let lastTokenAt   = Date.now();
    let retryCount    = 0;
    const timeoutId   = setInterval(() => {
      if (Date.now() - lastTokenAt <= STREAM_TIMEOUT_MS) return;
      clearInterval(timeoutId);
      if (assistantMessageId) { handOver('dropped'); return; }
      controller.abort();
      dispatch(resetStream());
      reportError('STREAM_TIMEOUT');
    }, 1000);

    // The browser lost the network: the stream won't deliver anything more, and waiting
    // for the fetch to notice can take a long time. A durable reply goes on regardless.
    const onOffline = () => { if (assistantMessageId) handOver('dropped'); };
    window.addEventListener('offline', onOffline);

    // The single exit for this turn however it ends: done, error, refusal, Stop, a dropped
    // connection, the idle timeout, or Stop pressed during the silent retry's 2s wait.
    const finish = () => {
      clearInterval(timeoutId);
      clearTimeout(stopTimer);
      window.removeEventListener('offline', onOffline);
      if (liveTurn === live) liveTurn = null;

      // The connection ended before the reply did. A durable reply (or, on a server
      // without durable replies, a stopped one being saved) is read back by polling.
      const dropped = accepted && !!assistantMessageId && !ended;
      if (handOverReason || dropped) {
        startReplyPolling(dispatch, store.getState, {
          chatId, assistantMessageId, reason: handOverReason ?? 'dropped',
        });
        return;
      }

      dispatch(stopStream());
      dispatch(chatApi.util.invalidateTags([{ type: 'Chat', id: chatId }, 'Chat']));
      // Every turn costs credits, so the cached balance is stale the moment a stream ends.
      dispatch(settingsApi.util.invalidateTags(['Credits']));
    };

    const doStream = async () => {
      const { body, json } = turn.makeBody();
      const headers: Record<string, string> = { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' };
      if (json) headers['Content-Type'] = 'application/json';

      assistantMessageId = null;
      ended = false;
      let pendingImageAssetId: string | null = null;
      let pendingImageMsgId:   string | null = null;
      // Set when this attempt hands over to the silent PROVIDER_ERROR retry: the
      // stream is still live, so `finally` must not tear down the timer, the Stop
      // button or the typing indicator underneath it.
      let willRetry = false;

      try {
        const res = await fetch(turn.url, {
          method: turn.method, headers, body, signal: controller.signal,
        });

        if (!res.ok) {
          const err: ApiErrorBody & { assistant_message_id?: string } = await res.json().catch(() => ({}));
          // Branch on the machine-readable code, never the copy — see web/CLAUDE.md.
          if (err.code === 'REPLY_IN_PROGRESS') {
            // This turn (same client_message_id) is still being written from an earlier
            // attempt whose connection dropped: follow it instead of starting another.
            assistantMessageId = err.assistant_message_id ?? null;
            handOverReason = 'dropped';
            return;
          }
          if (err.code === 'DUPLICATE_MESSAGE_ID') {
            // This exact turn already landed server-side on an earlier attempt (the
            // PROVIDER_ERROR retry raced a send that actually succeeded, or "Try
            // again" repeated a regenerate that had finished). There is nothing to
            // show and nothing to re-send — just resync the transcript from the
            // server's copy via the tag invalidation in finish().
            dispatch(resetStream());
            return;
          }
          // Refused before the stream: STREAM_LIMIT (429), INSUFFICIENT_CREDITS (402),
          // EMAIL_NOT_VERIFIED (403), CONTEXT_TOO_LONG (422), RATE_LIMIT_EXCEEDED, ...
          dispatch(resetStream());
          turn.onRefused?.();
          reportError(err.code ?? 'SERVER_ERROR', err.message ?? err.detail, retryAfterSeconds(err));
          return;
        }

        accepted = true;
        // The turn was accepted, so the account is spendable again.
        dispatch(setOutOfCredits(false));

        const reader  = res.body!.getReader();
        const decoder = new TextDecoder();
        let buffer    = '';
        let assistantContent  = '';
        let assistantThinking = '';

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;

          lastTokenAt = Date.now();
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const raw = line.slice(6).trim();
            if (raw === '[DONE]') break;

            try {
              const evt = JSON.parse(raw);
              switch (evt.type) {
                case 'started': {
                  // Durable reply (F001): from here a dropped connection is not a failure.
                  assistantMessageId = evt.assistant_message_id ?? null;
                  if (!assistantMessageId) break;
                  dispatch(streamStarted({ chatId, assistantMessageId }));
                  // Stop was pressed before the reply existed: aim it at the reply now.
                  if (store.getState().streaming.stopping) void requestStop(dispatch, chatId, assistantMessageId);
                  break;
                }
                case 'token':
                  assistantContent += evt.content ?? '';
                  dispatch(appendToken(evt.content ?? ''));
                  lastTokenAt = Date.now();
                  break;
                case 'thinking':
                  assistantThinking += evt.content ?? '';
                  dispatch(appendThinking(evt.content ?? ''));
                  break;
                case 'artifact_start':
                case 'artifact_token':
                  dispatch(updateArtifact({ artifact_id: evt.artifact_id, type: evt.artifact_type, title: evt.title, content: evt.content ?? '' }));
                  break;
                case 'model_route':
                  // G01: sent for every route other than a manual pick, before the first
                  // token, so the reply names the model that is really answering.
                  dispatch(setRoutedModel({
                    model:           evt.model,
                    model_name:      evt.model_name ?? evt.model,
                    colour_hex:      evt.colour_hex ?? null,
                    question_type:   evt.question_type ?? null,
                    source:          evt.source ?? null,
                    requested_model: evt.requested_model ?? null,
                    route_reason:    evt.route_reason ?? null,
                  }));
                  break;
                case 'done': {
                  ended = true;
                  const { streaming } = store.getState();
                  const routed = streaming.routedModel;
                  const msgId = evt.message_id ?? assistantMessageId ?? crypto.randomUUID();
                  const assistantMsg: Message = {
                    id: msgId, _id: msgId,
                    chat_id: chatId, role: 'assistant', content: assistantContent,
                    model: evt.model_used ?? routed?.model ?? selectedModel,
                    thinking_content: assistantThinking || null,
                    artifacts: [], attachments: [],
                    input_tokens: evt.usage?.input_tokens ?? null,
                    output_tokens: evt.usage?.output_tokens ?? null,
                    credits_deducted: evt.credits_deducted ?? null,
                    edited_at: null, is_branch_root: false, created_at: new Date().toISOString(),
                    image_asset_id: evt.image_asset_id ?? null,
                    image_url: null,
                    routed_from: evt.routed_from ?? null,
                    question_type: evt.question_type ?? routed?.question_type ?? null,
                    feedback: null,
                    status: evt.status ?? (streaming.stopping ? 'stopped' : 'done'),
                    model_name: evt.model_name ?? routed?.model_name ?? null,
                    requested_model: evt.requested_model ?? routed?.requested_model ?? null,
                    route_reason: evt.route_reason ?? routed?.route_reason ?? null,
                    // Phase 4 §4 / §5. Old API builds send neither.
                    context_dropped_turns: evt.context?.dropped_turns ?? null,
                    context_dropped_messages: evt.context?.dropped_messages ?? null,
                    context_summarized_messages: evt.context?.summarized_messages ?? null,
                    memory_updated: evt.memory_updated === true,
                  };
                  dispatch(addMessage(assistantMsg));
                  if (evt.image_asset_id) {
                    pendingImageAssetId = evt.image_asset_id;
                    pendingImageMsgId   = msgId;
                  }
                  if (evt.credit_balance != null) {
                    dispatch(updateUser({ credit_balance: evt.credit_balance }));
                  }
                  turn.onDone?.(msgId, {
                    memoryPending: typeof evt.memory_pending === 'boolean' ? evt.memory_pending : undefined,
                  });
                  break;
                }
                case 'error': {
                  if (evt.code === 'PROVIDER_ERROR' && retryCount < 1 && !store.getState().streaming.stopping) {
                    retryCount++;
                    willRetry = true;
                    ended = true;
                    setTimeout(() => {
                      // Stop pressed during the 2s wait: don't resurrect the stream.
                      if (controller.signal.aborted || store.getState().streaming.stopping) {
                        handOverReason = null;
                        finish();
                        return;
                      }
                      lastTokenAt = Date.now();
                      // Drop any partial text from the failed attempt; the resume
                      // regenerates the whole reply.
                      dispatch(startStream({ chatId }));
                      doStream();
                    }, 2000);
                    return;
                  }
                  ended = true;
                  if (evt.code === 'DUPLICATE_MESSAGE_ID') {
                    // Same turn already persisted (see the non-ok branch above) —
                    // just let finish() refetch the chat instead of surfacing an error.
                    break;
                  }
                  reportError(evt.code ?? 'PROVIDER_ERROR', evt.message, retryAfterSeconds(evt));
                  break;
                }
              }
            } catch { /* non-JSON line */ }
          }
        }
      } catch (err: unknown) {
        if ((err as Error).name !== 'AbortError') {
          // A durable reply is still being written: finish() hands it to polling.
          if (!assistantMessageId) reportError('NETWORK_ERROR');
        }
      } finally {
        if (!willRetry) finish();
        // else: the retry owns the stream (timer, Stop, indicator) from here.
      }

      // Poll for image result if an image-edit job was dispatched
      if (pendingImageAssetId && pendingImageMsgId) {
        pollImageAsset(pendingImageAssetId, pendingImageMsgId, token, dispatch);
      }
    };

    await doStream();
  }, [token, selectedModel, dispatch, store]);

  const sendMessage = useCallback(
    async (content: string, projectId: string | null = null, files: File[] = [], options: SendOptions = {}) => {
      if (!token) return;

      let chatId = options.chatId ?? activeChatId;
      dispatch(startStream({ chatId }));
      dispatch(setStreamError(null));

      // F030: the first reply in a chat created by this send gets an automatic title.
      let newChatTitle: string | null = null;
      // F007: a temporary chat is never listed, titled or used for memory.
      // Not inside a project: a temporary chat can't belong to one.
      let temporary = !chatId && !projectId && store.getState().chat.newChatTemporary;

      if (!chatId) {
        try {
          const res = await fetch('/api/chats', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' },
            body:    JSON.stringify({
              title: content.slice(0, 60), model: selectedModel, project_id: projectId,
              ...(temporary ? { temporary: true } : {}),
            }),
          });
          if (!res.ok) {
            const body: ApiErrorBody = await res.json().catch(() => ({}));
            if (isEmailNotVerified(res.status, body)) {
              dispatch(resetStream());
              dispatch(requireEmailVerification({ email: null }));
              return;
            }
            throw new Error('Failed to create chat');
          }
          const chat = await res.json();
          chatId = chat.id ?? chat._id;
          // An older API ignores `temporary`: then the chat is an ordinary one.
          temporary = chat.temporary === true;
          newChatTitle = temporary ? null : chat.title ?? content.slice(0, 60);
          dispatch(setActiveChat(chatId));
          dispatch(setStreamChat(chatId!));
          if (!temporary) dispatch(prependChat({ ...chat, id: chatId, _id: chatId }));
          navigate(`/chat/${chatId}`, { replace: true });
        } catch {
          dispatch(resetStream());
          dispatch(showToast({ message: 'Failed to create chat', type: 'error' }));
          return;
        }
        // Stop pressed while the chat was being created: there is no reply to stop yet.
        if (!store.getState().streaming.isStreaming) return;
      }
      const turnChatId = chatId!;

      // Clear draft on send
      localStorage.removeItem(`draft_${turnChatId}`);

      // Optimistic attachments: images from local blob URLs so they show immediately, other
      // files by name (no URL) until the transcript refetch brings the saved rows.
      const optimisticAttachments = files.map((f) => ({
        filename:   f.name,
        mime_type:  f.type,
        s3_url:     f.type.startsWith('image/') ? URL.createObjectURL(f) : '',
        size_bytes: f.size,
      }));

      // Generated once per turn (outside the stream attempt) so the PROVIDER_ERROR retry
      // resends the *same* id — that's what lets the backend recognize a retry as the
      // same turn instead of persisting and billing a second user message. It also
      // doubles as the optimistic message's id/_id: those are UI concerns only, and
      // there's no reason for the wire id and the local id to diverge.
      const retry = options.retry;
      const clientMessageId = retry?.clientMessageId ?? crypto.randomUUID();

      const userMsg: Message = {
        id: clientMessageId, _id: clientMessageId,
        chat_id: turnChatId, role: 'user', content,
        model: null, thinking_content: null, artifacts: [], attachments: optimisticAttachments,
        input_tokens: null, output_tokens: null, credits_deducted: null,
        edited_at: null, is_branch_root: false, created_at: new Date().toISOString(),
        image_asset_id: null, image_url: null,
      };
      // A retry of a turn the server saved has its user message on screen already
      // (under its server id). One the API refused up front was never saved, and the
      // post-error refetch removed its bubble: put it back once, keyed by the same id.
      const onScreen = store.getState().chat.activeMessages
        .some((m) => m.id === clientMessageId || m._id === clientMessageId);
      if (!retry || (!retry.persisted && !onScreen)) dispatch(addMessage(userMsg));

      await runTurn({
        chatId: turnChatId,
        method: 'POST',
        url:    `/api/chats/${turnChatId}/messages`,
        makeBody: () => {
          if (files.length > 0) {
            const fd = new FormData();
            fd.append('content', content);
            fd.append('model', selectedModel);
            fd.append('enable_thinking', '0');
            fd.append('client_message_id', clientMessageId);
            // Contract phase2.md §1: the reply outlives a dropped connection.
            fd.append('durable', '1');
            files.forEach((f) => fd.append('files[]', f));
            return { body: fd, json: false };
          }
          return {
            body: JSON.stringify({
              content, model: selectedModel, enable_thinking: false, enable_search: false,
              client_message_id: clientMessageId, durable: true,
            }),
            json: true,
          };
        },
        retry: { kind: 'send', content, clientMessageId, persisted: false },
        onDone: (replyId, { memoryPending }) => {
          if (newChatTitle !== null) scheduleTitleRefresh(dispatch, turnChatId, newChatTitle);
          // Re-read for the "Memory updated" marker only when the extraction job was queued
          // (done.memory_pending); an older API without the field falls back to the local guess.
          const check = memoryPending ?? shouldCheckMemory(store.getState(), turnChatId, content, temporary);
          if (check) scheduleMemoryRefresh(dispatch, turnChatId, replyId);
        },
      });
    },
    [token, activeChatId, selectedModel, dispatch, navigate, store, runTurn],
  );

  /**
   * Replaces the reply to `userMessageId` with a freshly streamed one (F004), via
   * `PATCH /api/chats/{id}/messages/{userMessageId}`. The API deletes every message
   * after the user message, so the caller confirms first when there are any beyond
   * the reply itself (contract phase1.md §2). Same streaming path as a send: typing
   * indicator, Stop, durable hand-over, the U03 error notice and its "Try again".
   */
  const regenerate = useCallback(async ({ userMessageId, content, clientMessageId }: RegenerateRequest) => {
    const state  = store.getState();
    const chatId = state.chat.activeChatId;
    if (!token || !chatId || !isServerMessageId(userMessageId) || state.streaming.isStreaming) return;

    const before  = state.chat.activeMessages;
    const hasMore = state.chat.hasMoreMessages;
    const id      = clientMessageId ?? crypto.randomUUID();

    dispatch(startStream({ chatId }));
    dispatch(setStreamError(null));
    // Mirror the server: the old reply and everything after it go, and the new reply
    // streams in under the user message.
    dispatch(truncateAfter(userMessageId));

    await runTurn({
      chatId,
      method: 'PATCH',
      url:    `/api/chats/${chatId}/messages/${userMessageId}`,
      makeBody: () => ({
        body: JSON.stringify({ content, model: selectedModel, client_message_id: id, durable: true }),
        json: true,
      }),
      retry: { kind: 'regenerate', userMessageId, content, clientMessageId: id },
      // A refusal before the stream changes nothing server-side (contract phase1.md
      // W3/W4), so give the transcript back; the refetch in finish() confirms it.
      onRefused: () => {
        if (store.getState().chat.activeChatId === chatId) {
          dispatch(setMessages({ messages: before, has_more: hasMore }));
        }
      },
    });
  }, [token, selectedModel, dispatch, store, runTurn]);

  /** Re-runs whatever failed, from the U03 notice's "Try again". */
  const retryTurn = useCallback((retry: StreamRetry, projectId: string | null = null) => {
    if (retry.kind === 'regenerate') {
      return regenerate({ userMessageId: retry.userMessageId, content: retry.content, clientMessageId: retry.clientMessageId });
    }
    return sendMessage(retry.content, projectId, [], { retry });
  }, [regenerate, sendMessage]);

  /**
   * Stop (contract phase2.md §1): ask the server to stop the reply, then let the stream
   * end with its own `done` (which carries the partial reply, saved as 'stopped'). If it
   * hasn't within 5s, close the connection and poll until the reply reads 'stopped'.
   * While polling, the same request stops it and the next poll picks up the result.
   */
  const stopGeneration = useCallback(async () => {
    const { streaming } = store.getState();
    if (!streaming.isStreaming || streaming.stopping) return;
    const chatId = streaming.chatId;
    const live   = streaming.mode === 'live' ? liveTurn : null;

    // Stop while the chat was still being created: nothing exists server-side yet.
    if (!chatId || (streaming.mode === 'live' && !live)) {
      dispatch(resetStream());
      return;
    }

    dispatch(setStopping(true));
    const accepted = await requestStop(dispatch, chatId, streaming.assistantMessageId);

    if (!live) {
      if (accepted) pollSoon(dispatch, store.getState);
      else {
        dispatch(setStopping(false));
        dispatch(showToast({ message: "Couldn't stop the reply. Please try again.", type: 'error' }));
      }
      return;
    }
    if (accepted) { live.awaitStop(); return; }
    if (live.durableId()) {
      // The reply keeps going server-side whatever this tab does, so say so.
      dispatch(setStopping(false));
      dispatch(showToast({ message: "Couldn't stop the reply. Please try again.", type: 'error' }));
      return;
    }
    // A server without the stop endpoint: closing the connection is how it stops.
    live.handOver('stopping');
  }, [dispatch, store]);

  return { sendMessage, regenerate, retryTurn, stopGeneration };
}

