import { createApi } from '@reduxjs/toolkit/query/react';
import type { ChatMeta, ChatDetail, FeedbackVote, CostEstimate, CostEstimateRequest } from '../../types/chat.types';
import type { AiModel } from '../../types/model.types';
import { baseQueryWithReauth } from '../../utils/baseQuery';

interface PaginatedChats {
  data: ChatMeta[];
  meta: { current_page: number; per_page: number; total: number; has_more: boolean };
}

export const chatApi = createApi({
  reducerPath: 'chatApi',
  baseQuery:   baseQueryWithReauth,
  tagTypes: ['Chat', 'Messages', 'Models'],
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
    createChat: builder.mutation<ChatMeta, { title?: string; model?: string; project_id?: string | null }>({
      query: (body) => ({ url: '/chats', method: 'POST', body }),
      invalidatesTags: ['Chat'],
    }),
    updateChat: builder.mutation<ChatMeta, { id: string; title?: string; system_prompt?: string | null; model?: string }>({
      query: ({ id, ...body }) => ({ url: `/chats/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: 'Chat', id }],
    }),
    deleteChat: builder.mutation<void, string>({
      query: (id) => ({ url: `/chats/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Chat'],
    }),
    toggleStar: builder.mutation<{ starred: boolean }, string>({
      query: (id) => ({ url: `/chats/${id}/star`, method: 'PATCH' }),
      invalidatesTags: ['Chat'],
    }),
    createShare: builder.mutation<{ share_url: string; token: string; expires_at: string | null }, string>({
      query: (id) => ({ url: `/chats/${id}/share`, method: 'GET' }),
    }),
    revokeShare: builder.mutation<void, string>({
      query: (id) => ({ url: `/chats/${id}/share`, method: 'DELETE' }),
    }),
    moveChat: builder.mutation<void, { id: string; project_id: string | null }>({
      query: ({ id, project_id }) => ({ url: `/chats/${id}/move`, method: 'PATCH', body: { project_id } }),
      invalidatesTags: ['Chat'],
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
  useCreateChatMutation,
  useUpdateChatMutation,
  useDeleteChatMutation,
  useToggleStarMutation,
  useCreateShareMutation,
  useRevokeShareMutation,
  useMoveChatMutation,
  useSubmitFeedbackMutation,
  useStopReplyMutation,
  useEstimateCostMutation,
  useGetModelsQuery,
} = chatApi;
