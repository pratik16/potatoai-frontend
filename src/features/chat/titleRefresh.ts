import type { AppDispatch } from '../../app/store';
import { chatApi } from './chatApi';
import { updateChatTitle } from './chatSlice';

/**
 * F030 (contract phase2.md §4): after the first reply in a new chat the backend writes a
 * 3-6 word title in a background job. Look at the chat about 3s and 8s later, and keep
 * looking every 2.5s while the API says `title_pending: true`. When the title changes,
 * the sidebar list is refetched and the open chat's header is patched in place, so the
 * transcript itself is not reloaded.
 */
const FIRST_CHECK_MS   = 3_000;
const SECOND_CHECK_MS  = 5_000;   // i.e. about 8s after the reply
const PENDING_POLL_MS  = 2_500;
const MAX_CHECKS       = 10;      // about 25s; a title job that slow isn't worth waiting on

export function scheduleTitleRefresh(dispatch: AppDispatch, chatId: string, initialTitle: string): void {
  let checks = 0;

  const apply = (title: string) => {
    dispatch(chatApi.util.updateQueryData('getChat', { id: chatId }, (draft) => { draft.title = title; }));
    dispatch(chatApi.util.invalidateTags([{ type: 'Chat', id: 'LIST' }]));
    dispatch(updateChatTitle({ id: chatId, title }));
  };

  const check = async () => {
    checks++;
    let title: string | undefined;
    let pending: boolean | undefined;
    try {
      // limit 1: a separate, cheap cache entry. Only the chat's own fields matter here.
      const chat = await dispatch(chatApi.endpoints.getChat.initiate(
        { id: chatId, limit: 1 }, { subscribe: false, forceRefetch: true },
      )).unwrap();
      title   = chat.title;
      pending = chat.title_pending;
    } catch { /* try again on the next check, if there is one */ }

    if (title !== undefined && title !== initialTitle) { apply(title); return; }
    if (checks >= MAX_CHECKS) return;
    if (pending === true) { setTimeout(check, PENDING_POLL_MS); return; }
    // Not pending, an older API (no title_pending) or a failed read: one more look at about 8s.
    if (checks === 1) setTimeout(check, SECOND_CHECK_MS);
  };

  setTimeout(check, FIRST_CHECK_MS);
}
