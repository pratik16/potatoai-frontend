export interface User {
  id:                  number;
  name:                string;
  username:            string | null;
  email:               string;
  full_name:           string | null;
  avatar_url:          string | null;
  timezone:            string;
  theme:               'dark' | 'light' | 'system';
  ui_theme:            'potato' | 'claude';
  font_size:           'small' | 'medium' | 'large';
  compact_mode:        boolean;
  default_model:       string | null;
  lightweight_image_model: boolean;
  streaming_enabled:   boolean;
  show_token_count:    boolean;
  /** Phase 4 §5: on by default for every account. */
  memory_enabled:      boolean;
  /** Phase 4 §5: when the one-time "Memory is on" notice was dismissed; null = not yet. Optional: not on every payload. */
  memory_notice_seen_at?: string | null;
  /** Phase 5 §2: when the one-time Auto tip was dismissed; null = not yet. Optional: older payloads omit it. */
  auto_tip_seen_at?: string | null;
  thinking_enabled:    boolean;
  math_rendering:      boolean;
  diagram_rendering:   boolean;
  email_notifications: boolean;
  low_credit_alerts:   boolean;
  two_factor_enabled:  boolean;
  /** A14 (contract phase3.md §1): unused recovery codes. Only on `GET /user/settings`. */
  two_factor_recovery_codes_left?: number;
  credit_balance:      number;
  email_verified_at:   string | null;
  /**
   * F035 (contract phase2.md §5). Only on `GET /user/settings` and its PUT; the login
   * payload may omit it, so read it from the settings query, not the auth user.
   */
  custom_instructions?: CustomInstructions;
}

export interface CustomInstructions {
  enabled:        boolean;
  /** At most 1500 characters (counted as the API does: code points). */
  about_you:      string;
  response_style: string;
}

export interface AuthState {
  user:            User | null;
  token:           string | null;
  isAuthenticated: boolean;
  isLoading:       boolean;
}

export interface LoginRequest {
  email:       string;
  password:    string;
  remember_me: boolean;
}

export interface RegisterRequest {
  name:                  string;
  email:                 string;
  password:              string;
  password_confirmation: string;
}

export interface AuthResponse {
  token:        string;
  access_token: string;
  user:         User;
  /**
   * Register only: true when the new account's email still needs verifying
   * (replica/contracts/phase0b-auth.md §1). The client must route to /verify-email,
   * not the chat. Absent on older backends and on every other auth response.
   */
  requires_verification?: boolean;
}

/**
 * One signed-in device (contract phase3.md §1, Sessions). Normalised by
 * `normalizeSession` in settingsApi: the pre-phase-3 API sends `device_name` /
 * `ip_address` / `is_current`, the contract names `ip` and `current`.
 */
export interface ActiveSession {
  id:             number | string;
  device_name:    string;
  ip_address:     string | null;
  last_active_at: string | null;
  created_at:     string | null;
  is_current:     boolean;
}

/** `POST /api/user/2fa/enable` (contract phase3.md §1). No QR URL: the client draws it. */
export interface TwoFactorSetup {
  secret:      string;
  otpauth_uri: string;
}

/** How a sensitive action proves it is the account owner (2FA off, recovery codes). */
export type TwoFactorProof =
  | { code: string }
  | { recovery_code: string }
  | { password: string };

/**
 * 403 TWO_FACTOR_REQUIRED from any sign-in path (contract phase3.md §1). 403, not 401,
 * so baseQuery's session-expired logout never fires on it.
 */
export interface TwoFactorChallengeBody {
  code:            'TWO_FACTOR_REQUIRED';
  message?:        string;
  challenge_token: string;
  /** Seconds. */
  expires_in:      number;
}

/** `POST /api/auth/2fa/challenge`. */
export type TwoFactorChallengeRequest =
  | { challenge_token: string; code: string }
  | { challenge_token: string; recovery_code: string };

/** `GET /api/user/export/status` (contract phase3.md §2). */
export type ExportStatusValue = 'none' | 'queued' | 'running' | 'ready' | 'failed';
export interface ExportStatus {
  export_id:    string | null;
  status:       ExportStatusValue;
  created_at:   string | null;
  expires_at:   string | null;
  size_bytes:   number | null;
  download_url: string | null;
  /** Backend notes: the same signed link, relative (same origin), and when that link stops working. */
  download_path?:           string | null;
  download_url_expires_at?: string | null;
}

/** `DELETE /api/user` body (contract phase3.md §2). */
export interface DeleteAccountRequest {
  confirmation:   'DELETE';
  password?:      string;
  id_token?:      string;
  code?:          string;
  recovery_code?: string;
}

export interface CreditBalance {
  balance:              number;
  lifetime_earned:      number;
  lifetime_spent:       number;
  reset_date:           string;
}

export interface CreditTransaction {
  type:           string;
  amount_decimal: number;
  description:    string;
  created_at:     string;
}
