import { useAppSelector } from '../../app/hooks';
import { useGetChatQuery } from './chatApi';

/**
 * F007 (contract phase4.md §2): true when the open chat is temporary. Read from the open
 * chat's cached `GET /chats/{id}` (same cache entry as ChatPage), so it costs no request.
 * A temporary chat can't be shared, branched, edited into a new chat or moved.
 */
export function useIsTemporaryChat(): boolean {
  const chatId = useAppSelector((s) => s.chat.activeChatId);
  const { temporary } = useGetChatQuery({ id: chatId ?? '' }, {
    skip: !chatId,
    selectFromResult: ({ data }) => ({ temporary: data?.temporary === true }),
  });
  return temporary;
}
