import type { AppDispatch } from '../../app/store';
import { chatApi } from './chatApi';
import { updateMessageById } from './chatSlice';

/**
 * F011 (contract phase4.md §5): whether a turn saved or removed a memory is decided by a
 * background job after the reply, so the `done` frame usually can't say. Look at the
 * reply again about 4s and 10s later and mark it "Memory updated" when the job flagged
 * it. Only the one message is patched; the transcript is not reloaded.
 */
const CHECKS_MS = [4_000, 6_000];

export function scheduleMemoryRefresh(dispatch: AppDispatch, chatId: string, replyId: string): void {
  let i = 0;
  const check = async () => {
    try {
      const chat = await dispatch(chatApi.endpoints.getChat.initiate(
        { id: chatId, limit: 2 }, { subscribe: false, forceRefetch: true },
      )).unwrap();
      const reply = chat.messages.find((m) => (m._id ?? m.id) === replyId || m.id === replyId);
      if (reply?.memory_updated) {
        dispatch(updateMessageById({ id: replyId, update: { memory_updated: true } }));
        dispatch(chatApi.util.updateQueryData('getChat', { id: chatId }, (draft) => {
          const m = draft.messages.find((x) => (x._id ?? x.id) === replyId);
          if (m) m.memory_updated = true;
        }));
        return;
      }
    } catch { /* best effort, like the flag itself */ }
    if (++i < CHECKS_MS.length) setTimeout(check, CHECKS_MS[i]);
  };
  setTimeout(check, CHECKS_MS[0]);
}
