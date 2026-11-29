import { EmptyState } from '../features/chat/components/EmptyState';
import { MessageInput } from '../features/chat/components/MessageInput';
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
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-4">
      <div className="absolute right-3 top-3">
        <TemporaryChatToggle />
      </div>
      <div className="w-full max-w-3xl">
        <EmptyState temporary={temporary} />
        {temporary && <TemporaryChatBanner className="mb-3" />}
        <MessageInput variant="hero" />
      </div>
    </div>
  );
}
