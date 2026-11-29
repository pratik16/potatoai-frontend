import { createApi } from '@reduxjs/toolkit/query/react';
import type {
  ChatMeta, ChatDetail, FeedbackVote, CostEstimate, CostEstimateRequest, ShareResponse,
  ChatShareInfo, BranchRequest, BranchResponse, ChatSearchResponse, ContinueSummaryResponse,
} from '../../types/chat.types';
import type { AiModel } from '../../types/model.types';
import { baseQueryWithReauth } from '../../utils/baseQuery';

interface PaginatedChats {
  data: ChatMeta[];
  meta: { current_page: number; per_page: number; total: number; has_more: boolean };
}

export const chatApi = createApi({
  reducerPath: 'chatApi',
  baseQuery:   baseQueryWithReauth,
  tagTypes: ['Chat', 'Messages', 'Models', 'Share', 'Search'],
  endpoints: (builder) => ({
    getChats: builder.query<ChatMeta[], { page?: number; per_page?: number; search?: string; starred?: boolean; project_id?: string } | void>({
      query: (params) => {
        const q = new URLSearchParams();
        if (params?.page)       q.set('page',       String(params.page));
        if (params?.per_page)   q.set('per_page',   String(params.per_page));
        if (params?.search)     q.set('search',     params.search);
        if (params?.starred)    q.set('starred',    '1');
        if (params?.project_id) q.set('project_id', params.project_id);
        return `/chats?${q}`;
      },
      transformResponse: (r: PaginatedChats) => r.data,
      // LIST lets the title refresh (F030) refetch just the sidebar, not every open transcript.
      providesTags: ['Chat', { type: 'Chat', id: 'LIST' }],
    }),
    getChat: builder.query<ChatDetail, { id: string; before_id?: string; limit?: number }>({
      query: ({ id, before_id, limit }) => {
        const q = new URLSearchParams();
        if (before_id) q.set('before_id', before_id);
        if (limit)     q.set('limit', String(limit));
        const qs = q.toString();
        return `/chats/${id}${qs ? `?${qs}` : ''}`;
      },
      providesTags: (_r, _e, { id }) => [{ type: 'Chat', id }, { type: 'Messages', id }],
    }),
    /**
     * Server search across the caller's chats (phase4.md §1): titles and message text, one
     * best match per chat, with a `<mark>`ed snippet. Temporary chats are never included.
     * 422 SEARCH_QUERY_INVALID (q not 2-200 chars), 429 rate limited (60/min).
     */
    searchChats: builder.query<ChatSearchResponse, { q: string; limit?: number; cursor?: string | null }>({
      query: ({ q, limit = 20, cursor }) => {
        const p = new URLSearchParams({ q, limit: String(limit) });
        if (cursor) p.set('cursor', cursor);
        return `/chats/search?${p}`;
      },
      // A chat renamed or deleted elsewhere drops out of the next search.
      providesTags: ['Search'],
      keepUnusedDataFor: 30,
    }),
    createChat: builder.mutation<ChatMeta, { title?: string; model?: string; project_id?: string | null; temporary?: boolean }>({
      query: (body) => ({ url: '/chats', method: 'POST', body }),
      invalidatesTags: ['Chat'],
    }),
    updateChat: builder.mutation<ChatMeta, { id: string; title?: string; system_prompt?: string | null; model?: string }>({
      query: ({ id, ...body }) => ({ url: `/chats/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'Chat', id }, 'Search'],
    }),
    deleteChat: builder.mutation<void, string>({
      query: (id) => ({ url: `/chats/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Chat', 'Search'],
    }),
    /**
     * G03 (phase4.md §4): a new chat that starts with a summary of this one, written by a
     * house-cost model. 201 `{chat}`. 409 TEMPORARY_CHAT, 429 rate limited (10/hour).
     */
    continueSummary: builder.mutation<ContinueSummaryResponse, string>({
      query: (id) => ({ url: `/chats/${id}/continue-summary`, method: 'POST' }),
      invalidatesTags: [{ type: 'Chat', id: 'LIST' }],
    }),
    toggleStar: builder.mutation<{ starred: boolean }, string>({
      query: (id) => ({ url: `/chats/${id}/star`, method: 'PATCH' }),
      invalidatesTags: ['Chat'],
    }),
    /**
     * The chat's share link, read on its own (A16): `GET /chats/{id}` with one message.
     * The share dialog uses it from the sidebar, where no transcript is loaded.
     */
    getChatShare: builder.query<ChatShareInfo | null, string>({
      query: (id) => `/chats/${id}?limit=1`,
      transformResponse: (r: ChatDetail) => r.share ?? null,
      providesTags: (_r, _e, id) => [{ type: 'Share', id }],
    }),
    /**
     * Creates the link, or updates its snapshot to now with the same token (contract
     * phase3.md §3). POST: the GET alias stays only for the legacy app.
     */
    createShare: builder.mutation<ShareResponse, string>({
      query: (id) => ({ url: `/chats/${id}/share`, method: 'POST' }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        const share: ChatShareInfo = { token: data.token, share_url: data.share_url, updated_at: data.updated_at };
        dispatch(chatApi.util.upsertQueryData('getChatShare', id, share));
        // Patch the open transcript in place: a refetch would reset the chat mid-reply.
        dispatch(chatApi.util.updateQueryData('getChat', { id }, (draft) => { draft.share = share; }));
      },
    }),
    revokeShare: builder.mutation<{ revoked: boolean }, string>({
      query: (id) => ({ url: `/chats/${id}/share`, method: 'DELETE' }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        await queryFulfilled;
        dispatch(chatApi.util.upsertQueryData('getChatShare', id, null));
        dispatch(chatApi.util.updateQueryData('getChat', { id }, (draft) => { draft.share = null; draft.share_token = null; }));
      },
    }),
    /** F010: 404 PROJECT_NOT_FOUND when the project isn't the caller's. Returns the chat. */
    moveChat: builder.mutation<ChatMeta, { id: string; project_id: string | null }>({
      query: ({ id, project_id }) => ({ url: `/chats/${id}/move`, method: 'PATCH', body: { project_id } }),
      invalidatesTags: [{ type: 'Chat', id: 'LIST' }],
      async onQueryStarted({ id, project_id }, { dispatch, queryFulfilled }) {
        await queryFulfilled;
        dispatch(chatApi.util.updateQueryData('getChat', { id }, (draft) => { draft.project_id = project_id; }));
      },
    }),
    /**
     * F006: copies the chat up to a message into a new chat (`branch`), or up to just
     * before a user message (`edit`, the client then sends the edited text). 201.
     * Errors: 404 NOT_FOUND, 422 BRANCH_INVALID_MESSAGE.
     */
    branchChat: builder.mutation<BranchResponse, BranchRequest>({
      query: ({ chatId, ...body }) => ({ url: `/chats/${chatId}/branch`, method: 'POST', body }),
      invalidatesTags: [{ type: 'Chat', id: 'LIST' }],
    }),
    /**
     * Rates a reply (F005). `vote: null` clears the caller's rating. No tag is
     * invalidated: MessageActions updates the message optimistically, and a
     * transcript refetch per click would re-render the whole chat.
     */
    submitFeedback: builder.mutation<{ vote?: FeedbackVote | null } | void, { chatId: string; msgId: string; vote: FeedbackVote | null }>({
      query: ({ chatId, msgId, vote }) => ({
        url: `/chats/${chatId}/messages/${msgId}/feedback`,
        method: 'POST',
        body: { vote },
      }),
    }),
    /**
     * Stops the reply being written in a chat (F001, contract phase2.md §1). Works for
     * durable and live streams; `stopped: false` means nothing was streaming. No tags:
     * the caller waits for the stream's `done` or polls until the reply reads `stopped`.
     */
    stopReply: builder.mutation<{ stopped: boolean }, { chatId: string; assistantMessageId?: string | null }>({
      query: ({ chatId, assistantMessageId }) => ({
        url: `/chats/${chatId}/stop`,
        method: 'POST',
        body: assistantMessageId ? { assistant_message_id: assistantMessageId } : {},
      }),
    }),
    /**
     * What the next send would cost (F024 / G02, contract phase2.md §3). Charges nothing;
     * rate limited at about 60/min, and the composer keeps the last estimate on any error.
     * A mutation only because it is a POST: nothing is cached or invalidated.
     */
    estimateCost: builder.mutation<CostEstimate, CostEstimateRequest>({
      query: (body) => ({ url: '/chats/estimate', method: 'POST', body }),
    }),
    getModels: builder.query<AiModel[], void>({
      query: () => '/models',
      transformResponse: (r: { data: AiModel[] } | AiModel[]) =>
        Array.isArray(r) ? r : r.data,
      providesTags: ['Models'],
    }),
  }),
});

export const {
  useGetChatsQuery,
  useGetChatQuery,
  useLazyGetChatQuery,
  useSearchChatsQuery,
  useCreateChatMutation,
  useContinueSummaryMutation,
  useUpdateChatMutation,
  useDeleteChatMutation,
  useToggleStarMutation,
  useGetChatShareQuery,
  useCreateShareMutation,
  useRevokeShareMutation,
  useMoveChatMutation,
  useBranchChatMutation,
  useSubmitFeedbackMutation,
  useStopReplyMutation,
  useEstimateCostMutation,
  useGetModelsQuery,
} = chatApi;
