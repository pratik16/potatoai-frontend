import type { Artifact } from './artifact.types';

export interface ChatMeta {
  id:              string;
  _id:             string;   // MongoDB _id alias for compat
  title:           string;
  model:           string | null;
  project_id:      string | null;
  starred:         boolean;
  last_message_at: string | null;
  message_count:   number;
  created_at:      string;
  /**
   * F030: true while the automatic-title job hasn't saved a title yet. Absent on
   * older API builds, which the client treats as "unknown" (see useTitleRefresh).
   */
  title_pending?:  boolean;
  /** F006 (contract phase3.md §5): set on a chat made by Branch or Edit. */
  branched_from?:  { chat_id: string; message_id: string } | null;
  /**
   * F007 (contract phase4.md §2): not listed, not searchable, never used for memory, not
   * shareable/branchable/movable, deleted 24h after its last message. Absent means false.
   */
  temporary?:      boolean;
}

export interface Message {
  id:               string;
  _id:              string;
  chat_id:          string;
  role:             'user' | 'assistant';
  content:          string;
  model:            string | null;
  thinking_content: string | null;
  artifacts:        Artifact[];
  attachments:      Attachment[];
  input_tokens:     number | null;
  output_tokens:    number | null;
  credits_deducted: number | null;
  edited_at:        string | null;
  is_branch_root:   boolean;
  created_at:       string;
  // image editing in chat
  image_asset_id?:  string | null;
  image_url?:       string | null;
  // Client-side only: why the image never arrived. The spinner keys off
  // image_asset_id && !image_url, so without this a failed job spins forever.
  image_error?:     string | null;
  // Set on the `done` SSE frame when the turn was routed by Auto rather than a
  // user-picked model. `model` above is already the concrete model that
  // answered (e.g. 'claude-sonnet-4-5') — these two only annotate *how* it got
  // picked, for the "Auto → …" badge in MessageBubble.
  routed_from?:     string | null;
  question_type?:   string | null;
  /** The caller's own rating of this reply (F005). Absent on older API builds: treat as null. */
  feedback?:        FeedbackVote | null;
  /**
   * F001 durable replies (contract phase2.md §1). Absent on a legacy message: read as 'done'.
   * A 'streaming' reply is never put in the transcript: the streaming slice renders it.
   */
  status?:          MessageStatus;
  /** Set with status 'error': the chat stream code, e.g. PROVIDER_ERROR or STREAM_INTERRUPTED. */
  error_code?:      string | null;
  // G01 (contract phase2.md §2): which model answered, and why.
  model_name?:      string | null;
  /** What the user picked, including 'auto'. */
  requested_model?: string | null;
  route_reason?:    RouteReason | null;
  /**
   * Phase 4 §4: 'summary' marks the first message of a chat made by "Summarise and
   * continue", drawn as a "Summary of the previous chat" card. Absent on other messages.
   */
  kind?:            'summary' | null;
  /**
   * Phase 4 §4 (G03): turns (user + reply pairs) the model could no longer see when it wrote
   * this reply. With a rolling summary, counts only turns after the summarised ones.
   */
  context_dropped_turns?: number | null;
  /** Phase 4 §4 (G03): the same, counted in messages; the notice shows this number. */
  context_dropped_messages?: number | null;
  /**
   * Rolling summary: the oldest N messages this reply saw only as a summary (0 when none).
   * They come before any dropped ones. Absent on older API builds: treat as 0.
   */
  context_summarized_messages?: number | null;
  /** Phase 4 §5: this turn saved or deleted a memory (best effort, set by an async job). */
  memory_updated?:  boolean;
}

export type FeedbackVote = 'up' | 'down';
export type MessageStatus = 'streaming' | 'done' | 'stopped' | 'error';
export type RouteReason = 'manual' | 'auto' | 'vision_swap' | 'fallback';

export interface Attachment {
  filename:      string;
  mime_type:     string;
  s3_url:        string;
  s3_key?:       string;
  size_bytes?:   number;
  extracted_text?: string | null;
  /** Phase 4 §3: the extracted text was cut at 50,000 characters. */
  truncated?:      boolean;
  /** Phase 4 §3: characters of text extracted (after any cut). */
  extracted_chars?: number | null;
}

/** Phase 4 §3: the attachment kinds the cost estimate prices. */
export type AttachmentKind = 'docx' | 'csv' | 'xlsx' | 'pdf' | 'txt' | 'md' | 'image';

/** One `GET /api/chats/search` hit (contract phase4.md §1): the best match per chat. */
export interface ChatSearchResult {
  chat_id:    string;
  title:      string;
  project_id: string | null;
  updated_at: string | null;
  match:      'title' | 'message';
  message_id: string | null;
  /** About 160 characters, HTML-escaped except `<mark>` tags around the match. */
  snippet:    string;
  role:       'user' | 'assistant' | null;
}
export interface ChatSearchResponse {
  results:     ChatSearchResult[];
  next_cursor: string | null;
}

/** `POST /api/chats/{id}/continue-summary` (contract phase4.md §4). 201. */
export interface ContinueSummaryResponse {
  chat: ChatMeta;
}

/** The chat's active share link (A16, contract phase3.md §3). */
export interface ChatShareInfo {
  token:      string;
  share_url:  string;
  /** The snapshot cutoff: the link shows messages up to this time. */
  updated_at: string;
}

/** `POST /api/chats/{id}/share`: creates the link, or moves its snapshot to now (same token). */
export interface ShareResponse extends ChatShareInfo {
  created_at:    string;
  message_count: number;
}

/** `POST /api/chats/{id}/branch` (F006, contract phase3.md §5). */
export interface BranchRequest {
  chatId:          string;
  from_message_id: string;
  mode:            'branch' | 'edit';
}
export interface BranchResponse {
  chat:            ChatMeta;
  messages_copied: number;
}

export interface ChatDetail extends ChatMeta {
  system_prompt: string | null;
  share_token:   string | null;
  /** Phase 3 §3. Absent on an older API: read as unknown, the share dialog asks for it. */
  share?:        ChatShareInfo | null;
  messages:      Message[];
  /** True when older messages exist before the oldest one in this page. */
  has_more:      boolean;
  /** F001: true while any reply in this chat is still generating. */
  streaming?:    boolean;
  /** Rolling summary of the oldest messages, or null when none yet. Absent on older API builds. */
  context_summary?: ChatContextSummary | null;
}

/** The chat's rolling summary: how many of its oldest messages it stands in for. */
export interface ChatContextSummary {
  summarized_messages: number;
  updated_at:          string;
}

export interface ChatState {
  activeChatId:   string | null;
  selectedModel:  string;
  chats:          ChatMeta[];
  activeMessages: Message[];
  /** True when an older page can still be fetched with `before_id`. */
  hasMoreMessages: boolean;
  /** Set when the API rejects a send with code INSUFFICIENT_CREDITS. */
  outOfCredits:   boolean;
  /** The last failed send, shown above the input with the action that fixes it (replica U03). */
  streamError:    ChatStreamError | null;
  /** F007: the next new chat is created temporary (the toggle on the new-chat screen). */
  newChatTemporary: boolean;
}

/**
 * A send that failed, either before the stream (HTTP error body) or mid-stream (an
 * `error` SSE frame). `code` is the API's machine code; the UI branches on it only.
 */
export interface ChatStreamError {
  code:            string;
  /** Display copy only — never branch on it. */
  message:         string;
  /** The chat the failure belongs to, so it doesn't follow the user into another chat. */
  chatId:          string | null;
  /** Epoch ms when a RATE_LIMIT_EXCEEDED resets, if the API said. */
  retryAt:         number | null;
  /** Lets "Try again" resume the same turn (same client_message_id, no duplicate bill). */
  retry:           StreamRetry | null;
}

/**
 * What "Try again" re-runs. Both kinds reuse the failed attempt's client_message_id,
 * so the backend recognises a repeat of a turn that actually landed (409
 * DUPLICATE_MESSAGE_ID) instead of saving and billing it twice.
 */
export type StreamRetry =
  | {
      kind:            'send';
      content:         string;
      clientMessageId: string;
      /**
       * False when the API refused the send before the stream started: the server
       * never saved the user message, and the post-error refetch removed its
       * optimistic bubble, so the retry has to put it back.
       */
      persisted:       boolean;
    }
  | {
      kind:            'regenerate';
      /** The user message whose reply is regenerated (the PATCH target). */
      userMessageId:   string;
      content:         string;
      clientMessageId: string;
    };

export interface SendMessageRequest {
  content:            string;
  model:              string;
  enable_thinking:    boolean;
  enable_search:      boolean;
  /** Stable id generated once per turn so a retry doesn't re-persist/re-bill it. */
  client_message_id:  string;
}

/** `POST /api/chats/estimate` body (contract phase2.md §3). */
export interface CostEstimateRequest {
  chat_id?:     string;
  /** A model slug, or 'auto'. */
  model:        string;
  content:      string;
  /**
   * `mime`/`size` are the phase 2 shape; `type`/`size_bytes` the phase 4 one (§3). Both
   * are sent so either API build prices the files.
   */
  attachments?: { mime: string; size: number; type?: AttachmentKind; size_bytes?: number }[];
  web_search?:  boolean;
  project_id?:  string;
}

/** `POST /api/chats/estimate` response. A manual model gives min === max; Auto gives a range. */
export interface CostEstimate {
  credits_min:    number;
  credits_max:    number;
  is_range:       boolean;
  model_resolved: string | null;
  balance:        number;
  /**
   * Backend notes §3: true when a send with this input would pass the credit gate (the
   * real 402), reserve included. Absent on an older API: assume true.
   */
  affordable?:    boolean;
  /** Every number assumes a reply this long (600), the same as the credit gate. */
  assumed_output_tokens?: number;
  /** The next free top-up, or null when none is due. */
  free_topup:     { amount: number; at: string } | null;
}
