import { createApi } from '@reduxjs/toolkit/query/react';
import type { AuthResponse, LoginRequest, RegisterRequest, TwoFactorChallengeRequest, User } from '../../types/auth.types';
import { baseQueryWithReauth } from '../../utils/baseQuery';

export interface AuthConfigResponse {
  googleClientId: string | null;
  githubClientId: string | null;
  githubRedirectUri: string | null;
}

export const authApi = createApi({
  reducerPath: 'authApi',
  baseQuery:   baseQueryWithReauth,
  tagTypes: ['User'],
  endpoints: (builder) => ({
    getAuthConfig: builder.query<AuthConfigResponse, void>({
      query: () => '/auth/config',
      keepUnusedDataFor: 60,
    }),
    login: builder.mutation<AuthResponse, LoginRequest>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    register: builder.mutation<AuthResponse, RegisterRequest>({
      query: (body) => ({ url: '/auth/users/register', method: 'POST', body }),
    }),
    socialGoogle: builder.mutation<AuthResponse & { is_new_user: boolean }, { id_token: string }>({
      query: (body) => ({ url: '/auth/social/google', method: 'POST', body }),
    }),
    socialGithub: builder.mutation<AuthResponse & { is_new_user: boolean }, { code: string; state: string }>({
      query: (body) => ({ url: '/auth/social/github', method: 'POST', body }),
    }),
    /**
     * Second step of a sign-in that answered 403 TWO_FACTOR_REQUIRED (contract phase3.md §1).
     * Same success body as the original sign-in path. 422 TWO_FACTOR_INVALID_CODE (with
     * `attempts_left`), 410 TWO_FACTOR_CHALLENGE_EXPIRED, 429 TOO_MANY_ATTEMPTS.
     */
    twoFactorChallenge: builder.mutation<AuthResponse, TwoFactorChallengeRequest>({
      query: (body) => ({ url: '/auth/2fa/challenge', method: 'POST', body }),
    }),
    me: builder.query<User, void>({
      query: () => '/auth/me',
      providesTags: ['User'],
    }),
    logout: builder.mutation<void, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
    forgotPassword: builder.mutation<{ message: string }, { email: string }>({
      query: (body) => ({ url: '/auth/forgot-password', method: 'POST', body }),
    }),
    resetPassword: builder.mutation<{ message: string }, { token: string; email: string; password: string; password_confirmation: string }>({
      query: (body) => ({ url: '/auth/reset-password', method: 'POST', body }),
    }),
    resendVerification: builder.mutation<{ message: string }, { email: string }>({
      query: (body) => ({ url: '/auth/users/resend-verification', method: 'POST', body }),
    }),
    verifyEmailKey: builder.mutation<AuthResponse, { key: string }>({
      query: (body) => ({ url: '/auth/users/verify', method: 'POST', body }),
    }),
  }),
});

export const {
  useGetAuthConfigQuery,
  useLoginMutation,
  useRegisterMutation,
  useSocialGoogleMutation,
  useSocialGithubMutation,
  useTwoFactorChallengeMutation,
  useMeQuery,
  useLogoutMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useResendVerificationMutation,
  useVerifyEmailKeyMutation,
} = authApi;
