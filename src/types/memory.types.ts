/** One saved memory (contract phase4.md §5). Text is at most 300 characters. */
export interface Memory {
  id:             string;
  text:           string;
  created_at:     string;
  updated_at?:    string | null;
  source_chat_id: string | null;
}

/** `GET /api/user/memories`. */
export interface MemoriesResponse {
  enabled:     boolean;
  memories:    Memory[];
  /** The one-time "Memory is on" notice was already dismissed. */
  notice_seen: boolean;
}
