import { EmptyState } from '../features/chat/components/EmptyState';
import { MessageInput } from '../features/chat/components/MessageInput';
import { StarterPrompts } from '../features/chat/components/StarterPrompts';
import { TemporaryChatBanner, TemporaryChatToggle } from '../features/chat/components/TemporaryChat';
import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { setActiveChat, clearMessages } from '../features/chat/chatSlice';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function NewChatPage() {
  const dispatch = useAppDispatch();
  const temporary = useAppSelector((s) => s.chat.newChatTemporary);
  useDocumentTitle(temporary ? 'Temporary chat — PotatoAIHub' : 'New chat — PotatoAIHub');

  useEffect(() => {
    dispatch(setActiveChat(null));
    dispatch(clearMessages());
  }, [dispatch]);

  return (
    <div className="relative flex flex-1 flex-col items-center overflow-y-auto px-4 py-14">
      <div className="absolute right-3 top-3">
        <TemporaryChatToggle />
      </div>
      {/* my-auto, not justify-center: centred when it fits, scrollable from the top when it does not (375px). */}
      <div className="my-auto w-full max-w-3xl">
        <EmptyState temporary={temporary} />
        {temporary && <TemporaryChatBanner className="mb-3" />}
        <div className="mb-3"><StarterPrompts /></div>
        <MessageInput variant="hero" />
      </div>
    </div>
  );
}
