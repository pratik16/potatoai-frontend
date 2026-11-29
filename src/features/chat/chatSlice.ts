import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { ChatState, ChatMeta, ChatStreamError, Message } from '../../types/chat.types';

// Pre-fetch seed only. The live list comes from `GET /api/models` (admin-controlled
// `is_active`); ModelSelector self-corrects `selectedModel` to the first live model
// if this seed — or a previously chosen model — is no longer active. 'auto' is an
// exception: ModelSelector's self-heal treats it as always valid whenever the API's
// synthetic Auto row is present, so this default survives that check.
const DEFAULT_MODEL = 'auto';

const initialState: ChatState = {
  activeChatId:    null,
  selectedModel:   DEFAULT_MODEL,
  chats:           [],
  activeMessages:  [],
  hasMoreMessages: false,
  outOfCredits:    false,
  streamError:     null,
  newChatTemporary: false,
};

/** A single fetched page of transcript, newest-page-first per the `GET /chats/{id}` contract. */
interface MessagesPage {
  messages: Message[];
  has_more: boolean;
}

const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    setActiveChat: (state, action: PayloadAction<string | null>) => {
      state.activeChatId = action.payload;
      if (!action.payload) {
        state.activeMessages = [];
        state.hasMoreMessages = false;
      }
    },
    setModel: (state, action: PayloadAction<string>) => {
      state.selectedModel = action.payload;
    },
    setChats: (state, action: PayloadAction<ChatMeta[]>) => {
      state.chats = action.payload;
    },
    prependChat: (state, action: PayloadAction<ChatMeta>) => {
      state.chats.unshift(action.payload);
    },
    updateChatTitle: (state, action: PayloadAction<{ id: string; title: string }>) => {
      const chat = state.chats.find((c) => c._id === action.payload.id);
      if (chat) chat.title = action.payload.title;
    },
    toggleStar: (state, action: PayloadAction<string>) => {
      const chat = state.chats.find((c) => c._id === action.payload);
      if (chat) chat.starred = !chat.starred;
    },
    removeChat: (state, action: PayloadAction<string>) => {
      state.chats = state.chats.filter((c) => c._id !== action.payload);
    },
    /** Replaces the transcript wholesale — the initial (most-recent-page) load only. */
    setMessages: (state, action: PayloadAction<MessagesPage>) => {
      // A reply still being written (F001 durable replies, status 'streaming') is drawn
      // by the streaming slice, live or polled (TypingIndicator), never as a settled
      // bubble: otherwise a refetch mid-reply would show it twice.
      state.activeMessages = action.payload.messages.filter((m) => m.status !== 'streaming');
      state.hasMoreMessages = action.payload.has_more;
    },
    /** Splices an older page onto the front without disturbing the loaded tail — scroll-up pagination. */
    prependMessages: (state, action: PayloadAction<MessagesPage>) => {
      const known = new Set(state.activeMessages.map((m) => m._id ?? m.id));
      const older = action.payload.messages.filter((m) => !known.has(m._id ?? m.id));
      state.activeMessages = [...older, ...state.activeMessages];
      state.hasMoreMessages = action.payload.has_more;
    },
    addMessage: (state, action: PayloadAction<Message>) => {
      state.activeMessages.push(action.payload);
    },
    /** Adds a message, or replaces the loaded copy with the same id (a polled reply that just finished). */
    upsertMessage: (state, action: PayloadAction<Message>) => {
      const id  = action.payload._id ?? action.payload.id;
      const idx = state.activeMessages.findIndex((m) => (m._id ?? m.id) === id || m.id === id);
      if (idx === -1) state.activeMessages.push(action.payload);
      else state.activeMessages[idx] = action.payload;
    },
    updateLastMessage: (state, action: PayloadAction<Partial<Message>>) => {
      const last = state.activeMessages[state.activeMessages.length - 1];
      if (last) Object.assign(last, action.payload);
    },
    updateMessageById: (state, action: PayloadAction<{ id: string; update: Partial<Message> }>) => {
      const idx = state.activeMessages.findIndex(
        (m) => m.id === action.payload.id || m._id === action.payload.id,
      );
      if (idx !== -1) Object.assign(state.activeMessages[idx], action.payload.update);
    },
    /**
     * Drops every message after `id` (exclusive), the local mirror of what the
     * regenerate PATCH does server-side. No-op when `id` isn't loaded.
     */
    truncateAfter: (state, action: PayloadAction<string>) => {
      const idx = state.activeMessages.findIndex((m) => m.id === action.payload || m._id === action.payload);
      if (idx !== -1) state.activeMessages = state.activeMessages.slice(0, idx + 1);
    },
    clearMessages: (state) => {
      state.activeMessages = [];
      state.hasMoreMessages = false;
    },
    setOutOfCredits: (state, action: PayloadAction<boolean>) => {
      state.outOfCredits = action.payload;
    },
    setStreamError: (state, action: PayloadAction<ChatStreamError | null>) => {
      state.streamError = action.payload;
    },
    /** F007: stays as set for the session (like the toggle it mirrors), until switched off. */
    setNewChatTemporary: (state, action: PayloadAction<boolean>) => {
      state.newChatTemporary = action.payload;
    },
  },
});

export const {
  setActiveChat,
  setModel,
  setChats,
  prependChat,
  updateChatTitle,
  toggleStar,
  removeChat,
  setMessages,
  prependMessages,
  addMessage,
  upsertMessage,
  updateLastMessage,
  updateMessageById,
  truncateAfter,
  clearMessages,
  setOutOfCredits,
  setStreamError,
  setNewChatTemporary,
} = chatSlice.actions;

export default chatSlice.reducer;
