import { settingsApi } from '../settings/settingsApi';
import type { Memory, MemoriesResponse } from '../../types/memory.types';

/**
 * F011 memory (contract phase4.md §5), on the settings API (same base query, cache and
 * auth). Errors: 404 NOT_FOUND (not the caller's memory), 422 MEMORY_TEXT_INVALID.
 */
export const memoryApi = settingsApi
  .enhanceEndpoints({ addTagTypes: ['Memories'] })
  .injectEndpoints({
    endpoints: (builder) => ({
      getMemories: builder.query<MemoriesResponse, void>({
        query: () => '/user/memories',
        providesTags: ['Memories'],
      }),
      updateMemory: builder.mutation<{ memory: Memory }, { id: string; text: string }>({
        query: ({ id, text }) => ({ url: `/user/memories/${id}`, method: 'PATCH', body: { text } }),
        invalidatesTags: ['Memories'],
      }),
      deleteMemory: builder.mutation<void, string>({
        query: (id) => ({ url: `/user/memories/${id}`, method: 'DELETE' }),
        // Gone from the list at once; the refetch confirms.
        async onQueryStarted(id, { dispatch, queryFulfilled }) {
          const patch = dispatch(memoryApi.util.updateQueryData('getMemories', undefined, (d) => {
            d.memories = d.memories.filter((m) => m.id !== id);
          }));
          try { await queryFulfilled; } catch { patch.undo(); }
        },
        invalidatesTags: ['Memories'],
      }),
      deleteAllMemories: builder.mutation<void, void>({
        query: () => ({ url: '/user/memories', method: 'DELETE' }),
        invalidatesTags: ['Memories'],
      }),
      setMemoryEnabled: builder.mutation<{ enabled: boolean }, boolean>({
        query: (enabled) => ({ url: '/user/memories/settings', method: 'PUT', body: { enabled } }),
        async onQueryStarted(enabled, { dispatch, queryFulfilled }) {
          const patch = dispatch(memoryApi.util.updateQueryData('getMemories', undefined, (d) => { d.enabled = enabled; }));
          try { await queryFulfilled; } catch { patch.undo(); }
        },
        invalidatesTags: ['Settings'],
      }),
      markMemoryNoticeSeen: builder.mutation<void, void>({
        query: () => ({ url: '/user/memories/notice-seen', method: 'POST' }),
        async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
          dispatch(memoryApi.util.updateQueryData('getMemories', undefined, (d) => { d.notice_seen = true; }));
          // A failed write only means the notice may show once more; keep it hidden now.
          await queryFulfilled.catch(() => undefined);
        },
      }),
    }),
  });

export const {
  useGetMemoriesQuery,
  useUpdateMemoryMutation,
  useDeleteMemoryMutation,
  useDeleteAllMemoriesMutation,
  useSetMemoryEnabledMutation,
  useMarkMemoryNoticeSeenMutation,
} = memoryApi;

/** At most this many characters per memory (§5). */
export const MEMORY_MAX_CHARS = 300;
/** At most this many memories per account (§5). */
export const MEMORY_MAX_COUNT = 100;
