import { EmptyState } from '../features/chat/components/EmptyState';
import { ComposerFooter, MessageInput } from '../features/chat/components/MessageInput';
import { StarterPrompts } from '../features/chat/components/StarterPrompts';
import { ChatTopBar } from '../features/chat/components/ChatTopBar';
import { TemporaryChatBanner, TemporaryChatToggle } from '../features/chat/components/TemporaryChat';
import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { setActiveChat, clearMessages } from '../features/chat/chatSlice';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

/**
 * An empty new chat (contract phase6.md §2): the greeting, the composer centred under it and
 * the starter cards in a 2×2 grid below. The first message opens the chat, where the
 * composer docks at the bottom.
 */
export default function NewChatPage() {
  const dispatch = useAppDispatch();
  const temporary = useAppSelector((s) => s.chat.newChatTemporary);
  useDocumentTitle(temporary ? 'Temporary chat — PotatoAIHub' : 'New chat — PotatoAIHub');

  useEffect(() => {
    dispatch(setActiveChat(null));
    dispatch(clearMessages());
  }, [dispatch]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ChatTopBar actions={<TemporaryChatToggle />} />
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 sm:px-6">
        {/* my-auto, not justify-center: centred when it fits, scrollable from the top when it does not (375px). */}
        <div className="my-auto flex w-full max-w-3xl flex-col items-center gap-6 py-6 sm:gap-7" data-testid="new-chat-hero">
          <EmptyState temporary={temporary} />
          {temporary && <TemporaryChatBanner className="w-full" />}
          <MessageInput variant="hero" />
          <StarterPrompts />
        </div>
      </div>
      <ComposerFooter />
    </div>
  );
}
