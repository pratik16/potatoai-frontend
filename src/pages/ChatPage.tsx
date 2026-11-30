import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useStore } from 'react-redux';
import type { RootState } from '../app/store';
import { useAppDispatch, useAppSelector } from '../app/hooks';
import { setActiveChat, setMessages } from '../features/chat/chatSlice';
import { useGetChatQuery } from '../features/chat/chatApi';
import { ChatTopBar } from '../features/chat/components/ChatTopBar';
import { ChatArea } from '../features/chat/components/ChatArea';
import { MessageInput } from '../features/chat/components/MessageInput';
import { TemporaryChatBanner } from '../features/chat/components/TemporaryChat';
import { Spinner } from '../components/ui/Spinner';
import { isServerMessageId, pollImageAsset, useChat } from '../hooks/useChat';
import type { SendOnOpen } from '../features/chat/useBranch';
import { isPollingChat, startReplyPolling, stopReplyPolling, wasSettled } from '../features/chat/replyPolling';
import { resetStream } from '../features/chat/streamingSlice';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { stopReadAloud } from '../features/chat/readAloud';

export default function ChatPage() {
  const { chatId } = useParams<{ chatId: string }>();
  const dispatch   = useAppDispatch();
  const token      = useAppSelector((s) => s.auth.token);
  const store      = useStore<RootState>();
  const location   = useLocation();
  const navigate   = useNavigate();
  const { sendMessage } = useChat();
  const sentOnOpen = useRef<string | null>(null);

  const { data, isLoading } = useGetChatQuery({ id: chatId! }, { skip: !chatId });

  useDocumentTitle(data?.title ? `${data.title} — PotatoAIHub` : 'Chat — PotatoAIHub');

  useEffect(() => {
    if (data) {
      const id = data.id ?? data._id;
      // A new chat's first read can land before this tab's send is saved: keep the
      // optimistic messages (client ids) the read doesn't have yet, or the user's own
      // message would vanish until the reply ends.
      const { chat, streaming } = store.getState();
      const pending = streaming.isStreaming && streaming.chatId === id
        ? chat.activeMessages.filter((m) => m.chat_id === id && !isServerMessageId(m._id ?? m.id)
          && !data.messages.some((d) => d.role === m.role && d.content === m.content))
        : [];
      dispatch(setActiveChat(id));
      dispatch(setMessages({ messages: [...data.messages, ...pending], has_more: data.has_more }));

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
  }, [data, token, dispatch, store]);

  // Leaving this chat (another chat, or another page) empties the transcript. Only then:
  // a re-read of the same chat must not blank it, or the optimistic first message of a
  // new chat vanishes until the reply ends and the reader's scroll position is lost.
  useEffect(() => () => { dispatch(setActiveChat(null)); }, [chatId, dispatch]);
  // U12: leaving the chat stops a reply being read aloud.
  useEffect(() => () => { stopReadAloud(); }, [chatId]);

  // F006 Edit: the branch chat opens with the edited text in router state. Send it once,
  // after the copied transcript is on screen, then drop it from history so a reload or
  // Back never sends it again.
  const sendOnOpen = (location.state as { sendOnOpen?: SendOnOpen } | null)?.sendOnOpen;
  useEffect(() => {
    if (!sendOnOpen || !data || !chatId || (data.id ?? data._id) !== chatId) return;
    if (sentOnOpen.current === sendOnOpen.id) return;
    sentOnOpen.current = sendOnOpen.id;
    navigate(location.pathname, { replace: true, state: null });
    void sendMessage(sendOnOpen.content, data.project_id ?? null, [], { chatId });
  }, [sendOnOpen, data, chatId, navigate, location.pathname, sendMessage]);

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
      <ChatTopBar title={data?.title ?? 'Chat'} chat={data} />
      {data?.temporary && (
        <div className="border-b border-surface-3 px-4 py-2">
          <TemporaryChatBanner className="mx-auto max-w-3xl" />
        </div>
      )}
      <ChatArea />
      <MessageInput />
    </div>
  );
}
