import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Artifact } from '../../types/artifact.types';
import type { RouteReason } from '../../types/chat.types';

/**
 * Which model is answering the live reply (G01, contract phase2.md §2). Filled from the
 * `model_route` SSE frame (sent for every route other than `manual`, before the first
 * token) or, while polling, from the saved message's fields.
 */
export interface RoutedModelInfo {
  model:            string;
  model_name:       string;
  colour_hex?:      string | null;
  question_type?:   string | null;
  source?:          string | null;
  requested_model?: string | null;
  /** Absent on a pre-phase-2 `model_route` frame, which was only ever sent for Auto. */
  route_reason?:    RouteReason | null;
}

/**
 * How the live reply reaches the screen.
 *  - `live`:    the SSE stream of this tab's own send or regenerate.
 *  - `polling`: the stream is gone but the reply is still being written server-side
 *               (durable replies, F001): `GET /chats/{id}` every 2s renders it as it grows.
 */
export type StreamMode = 'live' | 'polling';

/**
 * Why we are polling, which decides the U07 banner:
 *  - `dropped`:  the connection was lost mid-reply ("Connection lost. Your reply is still being written.")
 *  - `resumed`:  the chat was opened (or the tab reloaded) while its reply was still being written
 *  - `stopping`: Stop was pressed and the stream didn't end in time; no banner, just wait for `stopped`
 */
export type PollReason = 'dropped' | 'resumed' | 'stopping';

interface StreamingState {
  isStreaming:        boolean;
  mode:               StreamMode;
  pollReason:         PollReason | null;
  /** The chat the reply belongs to; null for a brand-new chat until it is created. */
  chatId:             string | null;
  /** From the `started` SSE frame (durable replies). Stop and polling target it. */
  assistantMessageId: string | null;
  /** Stop was pressed and the server hasn't confirmed the reply ended yet. */
  stopping:           boolean;
  currentContent:     string;
  thinkingContent:    string;
  streamedArtifacts:  Partial<Artifact>[];
  /** Set mid-stream when the turn wasn't a manual pick; cleared at the start of the next stream. */
  routedModel:        RoutedModelInfo | null;
}

const initialState: StreamingState = {
  isStreaming:        false,
  mode:               'live',
  pollReason:         null,
  chatId:             null,
  assistantMessageId: null,
  stopping:           false,
  currentContent:     '',
  thinkingContent:    '',
  streamedArtifacts:  [],
  routedModel:        null,
};

const streamingSlice = createSlice({
  name: 'streaming',
  initialState,
  reducers: {
    /** A new live turn. `chatId` is unknown for a new chat until it is created. */
    startStream: (_state, action: PayloadAction<{ chatId?: string | null } | undefined>) => ({
      ...initialState,
      isStreaming: true,
      chatId:      action.payload?.chatId ?? null,
    }),
    setStreamChat: (state, action: PayloadAction<string>) => {
      state.chatId = action.payload;
    },
    /** The `started` SSE frame: the reply exists server-side and survives a dropped connection. */
    streamStarted: (state, action: PayloadAction<{ chatId: string; assistantMessageId: string }>) => {
      state.chatId             = action.payload.chatId;
      state.assistantMessageId = action.payload.assistantMessageId;
    },
    appendToken: (state, action: PayloadAction<string>) => {
      state.currentContent += action.payload;
    },
    appendThinking: (state, action: PayloadAction<string>) => {
      state.thinkingContent += action.payload;
    },
    /** Polling: the saved reply as it stands now (it replaces, it doesn't append). */
    setStreamSnapshot: (state, action: PayloadAction<{ content: string; thinking: string }>) => {
      // A poll can land on a save older than what the live stream already showed
      // (the server saves every ~1.5s): never step the visible text backwards.
      if (action.payload.content.length >= state.currentContent.length) state.currentContent = action.payload.content;
      if (action.payload.thinking.length >= state.thinkingContent.length) state.thinkingContent = action.payload.thinking;
    },
    updateArtifact: (state, action: PayloadAction<Partial<Artifact>>) => {
      const existing = state.streamedArtifacts.find(
        (a) => a.artifact_id === action.payload.artifact_id,
      );
      if (existing) {
        Object.assign(existing, action.payload);
      } else {
        state.streamedArtifacts.push(action.payload);
      }
    },
    setRoutedModel: (state, action: PayloadAction<RoutedModelInfo>) => {
      state.routedModel = action.payload;
    },
    /**
     * Hands the reply over to polling. Keeps what already streamed on screen; starts
     * a fresh state when nothing in this tab was streaming (a chat opened mid-reply).
     */
    beginPolling: (state, action: PayloadAction<{ chatId: string; assistantMessageId: string | null; reason: PollReason }>) => {
      if (!state.isStreaming) Object.assign(state, initialState);
      state.isStreaming        = true;
      state.mode               = 'polling';
      state.pollReason         = action.payload.reason;
      state.chatId             = action.payload.chatId;
      state.assistantMessageId = action.payload.assistantMessageId ?? state.assistantMessageId;
      if (action.payload.reason === 'stopping') state.stopping = true;
    },
    setStopping: (state, action: PayloadAction<boolean>) => {
      state.stopping = action.payload;
    },
    stopStream: (state) => {
      state.isStreaming = false;
      state.stopping    = false;
      state.pollReason  = null;
      state.mode        = 'live';
    },
    resetStream: () => initialState,
  },
});

export const {
  startStream,
  setStreamChat,
  streamStarted,
  appendToken,
  appendThinking,
  setStreamSnapshot,
  updateArtifact,
  setRoutedModel,
  beginPolling,
  setStopping,
  stopStream,
  resetStream,
} = streamingSlice.actions;

export default streamingSlice.reducer;
