import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from 'react-redux';
import type { RootState } from '../../app/store';
import { useAppDispatch } from '../../app/hooks';
import { showToast } from '../../app/uiSlice';
import { useBranchChatMutation } from './chatApi';
import { prependChat } from './chatSlice';
import { apiErrorMessage, asApiError, isNetworkError } from '../../utils/apiError';

/**
 * Router state a branch navigation carries: ChatPage sends `content` into the new chat
 * once it has loaded (F006 edit). `id` makes the send happen exactly once.
 */
export interface SendOnOpen {
  id:      string;
  content: string;
}

function branchError(err: unknown): string {
  if (isNetworkError(err)) return "You're offline. Reconnect and try again.";
  switch (asApiError(err).data?.code) {
    case 'BRANCH_INVALID_MESSAGE': return "That message can't be branched from. Wait for it to finish, then try again.";
    case 'NOT_FOUND':              return 'That message or chat no longer exists.';
    case 'TEMPORARY_CHAT':         return "A temporary chat can't be copied into a new chat.";
  }
  return apiErrorMessage(err, "Couldn't create the new chat. Please try again.");
}

/**
 * Edit and Branch from here (F006, contract phase3.md §5). Both make a new chat with
 * `POST /chats/{id}/branch` and open it; the original chat is never changed. An edit
 * then sends the new text there with the normal message POST, so streaming, billing
 * and limits are exactly those of any send.
 */
export function useBranch() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const store    = useStore<RootState>();
  const [branchChat, { isLoading }] = useBranchChatMutation();

  const run = useCallback(async (messageId: string, mode: 'branch' | 'edit', content?: string): Promise<boolean> => {
    const state  = store.getState();
    const chatId = state.chat.activeChatId;
    if (!chatId || state.streaming.isStreaming) return false;
    try {
      const res  = await branchChat({ chatId, from_message_id: messageId, mode }).unwrap();
      const chat = res.chat;
      const id   = chat.id ?? chat._id;
      dispatch(prependChat({ ...chat, id, _id: id }));
      const sendOnOpen: SendOnOpen | undefined = mode === 'edit' && content !== undefined
        ? { id: crypto.randomUUID(), content }
        : undefined;
      navigate(`/chat/${id}`, { state: sendOnOpen ? { sendOnOpen } : undefined });
      if (mode === 'branch') {
        dispatch(showToast({ message: 'Opened a new chat from that message. The original is unchanged.', type: 'success' }));
      }
      return true;
    } catch (err) {
      dispatch(showToast({ message: branchError(err), type: 'error' }));
      return false;
    }
  }, [branchChat, dispatch, navigate, store]);

  const branchFrom  = useCallback((messageId: string) => run(messageId, 'branch'), [run]);
  const editAndSend = useCallback((messageId: string, content: string) => run(messageId, 'edit', content), [run]);

  return { branchFrom, editAndSend, isBranching: isLoading };
}
