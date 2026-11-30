import { createApi } from '@reduxjs/toolkit/query/react';
import type {
  User, CreditBalance, CreditTransaction, ActiveSession, TwoFactorSetup, TwoFactorProof,
  ExportStatus, DeleteAccountRequest,
} from '../../types/auth.types';
import { baseQueryWithReauth } from '../../utils/baseQuery';

/** Raw session row: the pre-phase-3 field names, or the contract's (phase3.md §1). */
interface RawSession {
  id:              number | string;
  device_name?:    string | null;
  device?:         string | null;
  agent?:          string | null;
  user_agent?:     string | null;
  ip_address?:     string | null;
  ip?:             string | null;
  last_active_at?: string | null;
  created_at?:     string | null;
  is_current?:     boolean;
  current?:        boolean;
}

export function normalizeSession(r: RawSession): ActiveSession {
  return {
    id:             r.id,
    device_name:    r.device_name ?? r.device ?? r.agent ?? r.user_agent ?? 'Unknown device',
    ip_address:     r.ip ?? r.ip_address ?? null,
    last_active_at: r.last_active_at ?? null,
    created_at:     r.created_at ?? null,
    is_current:     Boolean(r.current ?? r.is_current),
  };
}

export const settingsApi = createApi({
  reducerPath: 'settingsApi',
  baseQuery:   baseQueryWithReauth,
  tagTypes: ['Settings', 'Sessions', 'Credits', 'ApiKeys', 'Prompts', 'Export'],
  endpoints: (builder) => ({
    getSettings: builder.query<User, void>({
      query: () => '/user/settings',
      providesTags: ['Settings'],
    }),
    updateSettings: builder.mutation<User, Partial<User>>({
      query: (body) => ({ url: '/user/settings', method: 'PUT', body }),
      invalidatesTags: ['Settings'],
    }),
    /**
     * U10 (phase5.md §2): the one-time Auto tip was dismissed. Idempotent, 204. Optimistic:
     * the cached settings say "seen" at once; a failed write is silent (the tip stays
     * dismissed for this session through ui.autoTipDismissed).
     */
    markAutoTipSeen: builder.mutation<void, void>({
      query: () => ({ url: '/user/auto-tip-seen', method: 'POST' }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const at = new Date().toISOString();
        dispatch(settingsApi.util.updateQueryData('getSettings', undefined, (d) => { d.auto_tip_seen_at = at; }));
        try { await queryFulfilled; } catch { /* silent by contract */ }
      },
    }),
    changePassword: builder.mutation<{ message: string }, { current_password: string; password: string; password_confirmation: string }>({
      query: (body) => ({ url: '/user/password', method: 'PUT', body }),
    }),
    uploadAvatar: builder.mutation<{ avatar_url: string }, FormData>({
      query: (body) => ({ url: '/user/avatar', method: 'POST', body }),
      invalidatesTags: ['Settings'],
    }),
    removeAvatar: builder.mutation<{ message: string }, void>({
      query: () => ({ url: '/user/avatar', method: 'DELETE' }),
      invalidatesTags: ['Settings'],
    }),
    /**
     * Phase 3 §1. Stores a pending secret; 2FA stays off until verify. 409
     * TWO_FACTOR_ALREADY_ENABLED when it is already on. The secret and URI never leave
     * the browser: the QR is drawn locally (components/ui/QrCode).
     */
    enable2FA: builder.mutation<TwoFactorSetup, void>({
      query: () => ({ url: '/user/2fa/enable', method: 'POST' }),
    }),
    /** 422 TWO_FACTOR_INVALID_CODE, 409 TWO_FACTOR_NOT_PENDING. Codes are shown once. */
    verify2FA: builder.mutation<{ enabled: boolean; recovery_codes: string[] }, { code: string }>({
      query: (body) => ({ url: '/user/2fa/verify', method: 'POST', body }),
      invalidatesTags: ['Settings'],
    }),
    /** 422 TWO_FACTOR_INVALID_CODE / INVALID_PASSWORD. */
    disable2FA: builder.mutation<{ enabled: boolean }, TwoFactorProof>({
      query: (body) => ({ url: '/user/2fa', method: 'DELETE', body }),
      invalidatesTags: ['Settings'],
    }),
    /** Replaces the old set. 422 TWO_FACTOR_INVALID_CODE. */
    regenerateRecoveryCodes: builder.mutation<{ recovery_codes: string[] }, { code: string }>({
      query: (body) => ({ url: '/user/2fa/recovery-codes', method: 'POST', body }),
      invalidatesTags: ['Settings'],
    }),
    getSessions: builder.query<ActiveSession[], void>({
      query: () => '/user/sessions',
      transformResponse: (r: { data: RawSession[] } | RawSession[]) =>
        (Array.isArray(r) ? r : r.data ?? []).map(normalizeSession),
      providesTags: ['Sessions'],
    }),
    revokeSession: builder.mutation<{ message: string }, number | string>({
      query: (id) => ({ url: `/user/sessions/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Sessions'],
    }),
    revokeAllSessions: builder.mutation<{ message: string }, void>({
      query: () => ({ url: '/user/sessions', method: 'DELETE' }),
      invalidatesTags: ['Sessions'],
    }),
    /**
     * Phase 3 §2: async export. 202 `{export_id, status}`; a second request within 24h is
     * 429 EXPORT_RECENTLY_REQUESTED with `retry_after_seconds` and the existing `export_id`.
     */
    requestExport: builder.mutation<{ export_id: string; status: ExportStatus['status'] }, void>({
      query: () => ({ url: '/user/export', method: 'POST' }),
      invalidatesTags: ['Export'],
    }),
    getExportStatus: builder.query<ExportStatus, void>({
      query: () => '/user/export/status',
      providesTags: ['Export'],
    }),
    getCredits: builder.query<CreditBalance, void>({
      query: () => '/user/credits',
      providesTags: ['Credits'],
    }),
    getTransactions: builder.query<{ data: CreditTransaction[]; meta: object }, { page?: number; type?: string } | void>({
      query: (params) => {
        const q = new URLSearchParams();
        if (params?.page) q.set('page', String(params.page));
        if (params?.type) q.set('type', params.type);
        return `/user/credits/transactions?${q}`;
      },
    }),
    getApiKeys: builder.query<{ data: ApiKey[] }, void>({
      query: () => '/user/api-keys',
      providesTags: ['ApiKeys'],
    }),
    createApiKey: builder.mutation<{ id: number; name: string; key: string; key_prefix: string; scopes: string[] }, { name: string; scopes: string[] }>({
      query: (body) => ({ url: '/user/api-keys', method: 'POST', body }),
      invalidatesTags: ['ApiKeys'],
    }),
    deleteApiKey: builder.mutation<{ message: string }, number>({
      query: (id) => ({ url: `/user/api-keys/${id}`, method: 'DELETE' }),
      invalidatesTags: ['ApiKeys'],
    }),
    /**
     * Phase 3 §2. 202 ACCOUNT_DELETION_STARTED. 422 INVALID_PASSWORD,
     * TWO_FACTOR_REQUIRED_FOR_DELETE, TWO_FACTOR_INVALID_CODE.
     */
    deleteAccount: builder.mutation<{ code?: string; message: string }, DeleteAccountRequest>({
      query: (body) => ({ url: '/user', method: 'DELETE', body }),
    }),
  }),
});

interface ApiKey {
  id: number;
  name: string;
  key_prefix: string;
  scopes: string[];
  last_used_at: string | null;
  created_at: string;
  revoked_at: string | null;
}

export const {
  useGetSettingsQuery,
  useUpdateSettingsMutation,
  useMarkAutoTipSeenMutation,
  useChangePasswordMutation,
  useUploadAvatarMutation,
  useRemoveAvatarMutation,
  useEnable2FAMutation,
  useVerify2FAMutation,
  useDisable2FAMutation,
  useRegenerateRecoveryCodesMutation,
  useGetSessionsQuery,
  useRevokeSessionMutation,
  useRevokeAllSessionsMutation,
  useRequestExportMutation,
  useGetExportStatusQuery,
  useGetCreditsQuery,
  useGetTransactionsQuery,
  useGetApiKeysQuery,
  useCreateApiKeyMutation,
  useDeleteApiKeyMutation,
  useDeleteAccountMutation,
} = settingsApi;
