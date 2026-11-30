import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

interface UiState {
  sidebarOpen:           boolean;
  keyboardShortcutsOpen: boolean;
  mobileDrawerOpen:      boolean;
  isOnline:              boolean;
  toast:                 { message: string; type: 'success' | 'error' | 'info' } | null;
  /**
   * Set when a paid call answers 403 EMAIL_NOT_VERIFIED (replica/contracts/phase0b-auth.md §3).
   * Code outside the router (baseQuery, the SSE hook) raises it; <EmailVerificationRedirect>
   * consumes it and navigates to /verify-email with `state: { email }`.
   */
  verificationRequired:  { email: string | null } | null;
  /** U10: the Auto tip was dismissed in this tab (holds even if the POST failed). */
  autoTipDismissed:      boolean;
  /** U05: bumped by Ctrl/Cmd+K; the sidebar focuses its search box when it changes. */
  searchFocusRequest:    number;
  /** U05: Up arrow in an empty composer asks this user message to open its editor (F006). */
  editRequest:           string | null;
  /** U09: a starter card filled the composer (n changes per click, so the same card twice still fills). */
  composerFill:          { text: string; n: number } | null;
  /** U05: bumped by Esc; the composer (which owns useChat) stops the reply when it changes. */
  stopRequest:           number;
  /** Phase 6: the sidebar's "Prompt library" asks the composer to open its library panel. */
  promptLibraryRequested: boolean;
}

// A 256px sidebar leaves a phone ~120px for the chat, so start collapsed below `md`.
const isNarrowViewport = typeof window !== 'undefined' && window.innerWidth < 768;

const initialState: UiState = {
  sidebarOpen:           !isNarrowViewport,
  keyboardShortcutsOpen: false,
  mobileDrawerOpen:      false,
  isOnline:              typeof navigator !== 'undefined' ? navigator.onLine : true,
  toast:                 null,
  verificationRequired:  null,
  autoTipDismissed:      false,
  searchFocusRequest:    0,
  editRequest:           null,
  composerFill:          null,
  stopRequest:           0,
  promptLibraryRequested: false,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toggleSidebar:           (state) => { state.sidebarOpen = !state.sidebarOpen; },
    setSidebarOpen:          (state, action: PayloadAction<boolean>) => { state.sidebarOpen = action.payload; },
    toggleKeyboardShortcuts: (state) => { state.keyboardShortcutsOpen = !state.keyboardShortcutsOpen; },
    setKeyboardShortcutsOpen: (state, action: PayloadAction<boolean>) => { state.keyboardShortcutsOpen = action.payload; },
    dismissAutoTip:          (state) => { state.autoTipDismissed = true; },
    requestSearchFocus:      (state) => { state.sidebarOpen = true; state.searchFocusRequest += 1; },
    requestEdit:             (state, action: PayloadAction<string | null>) => { state.editRequest = action.payload; },
    requestStop:             (state) => { state.stopRequest += 1; },
    fillComposer:            (state, action: PayloadAction<string>) => {
      state.composerFill = { text: action.payload, n: (state.composerFill?.n ?? 0) + 1 };
    },
    requestPromptLibrary:    (state, action: PayloadAction<boolean>) => { state.promptLibraryRequested = action.payload; },
    setMobileDrawer:         (state, action: PayloadAction<boolean>) => { state.mobileDrawerOpen = action.payload; },
    setOnline:               (state, action: PayloadAction<boolean>) => { state.isOnline = action.payload; },
    showToast:               (state, action: PayloadAction<UiState['toast']>) => { state.toast = action.payload; },
    clearToast:              (state) => { state.toast = null; },
    requireEmailVerification: (state, action: PayloadAction<{ email: string | null }>) => {
      state.verificationRequired = action.payload;
    },
    clearEmailVerificationRequired: (state) => { state.verificationRequired = null; },
  },
});

export const {
  toggleSidebar,
  setSidebarOpen,
  toggleKeyboardShortcuts,
  setKeyboardShortcutsOpen,
  dismissAutoTip,
  requestSearchFocus,
  requestEdit,
  fillComposer,
  requestStop,
  requestPromptLibrary,
  setMobileDrawer,
  setOnline,
  showToast,
  clearToast,
  requireEmailVerification,
  clearEmailVerificationRequired,
} = uiSlice.actions;

export default uiSlice.reducer;
