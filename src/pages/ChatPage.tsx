import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useStore } from 'react-redux';
import type { RootState } from '../app/store';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { setActiveChat, setMessages } from '../features/chat/chatSlice';
import { useGetChatQuery } from '../features/chat/chatApi';
import { ChatTopBar } from '../features/chat/components/ChatTopBar';
import { ChatArea } from '../features/chat/components/ChatArea';
import { MessageInput } from '../features/chat/components/MessageInput';
import { Spinner } from '../components/ui/Spinner';
import { pollImageAsset } from '../hooks/useChat';
import { isPollingChat, startReplyPolling, stopReplyPolling, wasSettled } from '../features/chat/replyPolling';
import { resetStream } from '../features/chat/streamingSlice';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ChatPage() {
  const { chatId } = useParams<{ chatId: string }>();
  const dispatch   = useAppDispatch();
  const token      = useAppSelector((s) => s.auth.token);
  const store      = useStore<RootState>();

  const { data, isLoading } = useGetChatQuery({ id: chatId! }, { skip: !chatId });

  useDocumentTitle(data?.title ? `${data.title} — PotatoAIHub` : 'Chat — PotatoAIHub');

  useEffect(() => {
    if (data) {
      dispatch(setActiveChat(data.id ?? data._id));
      dispatch(setMessages({ messages: data.messages, has_more: data.has_more }));

      // F001: opened (or reloaded) while a reply is still being written. Follow it by
      // polling, unless this tab is already streaming or polling something.
      const writing = [...data.messages].reverse().find((m) => m.role === 'assistant' && m.status === 'streaming');
      if (writing && !wasSettled(writing._id ?? writing.id) && !store.getState().streaming.isStreaming) {
        startReplyPolling(dispatch, store.getState, {
          chatId: data.id ?? data._id, assistantMessageId: writing._id ?? writing.id, reason: 'resumed',
        });
      }

      // Resume polling for any image that finished generating but image_url not yet set
      if (token) {
        data.messages.forEach((msg) => {
          if (msg.image_asset_id && !msg.image_url) {
            pollImageAsset(msg.image_asset_id, msg.id, token, dispatch);
          }
        });
      }
    }
    return () => { dispatch(setActiveChat(null)); };
  }, [data, token, dispatch, store]);

  // Leaving a chat whose reply is being polled: stop following it. The reply keeps being
  // written server-side, and opening the chat again picks it back up. (A live stream in
  // this tab is left alone, as before.)
  useEffect(() => () => {
    if (isPollingChat(chatId)) {
      stopReplyPolling();
      dispatch(resetStream());
    }
  }, [chatId, dispatch]);

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ChatTopBar title={data?.title ?? 'Chat'} />
      <ChatArea />
      <MessageInput />
    </div>
  );
}
