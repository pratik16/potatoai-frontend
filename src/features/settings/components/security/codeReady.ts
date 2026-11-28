/** True when the value is complete enough to submit for its kind. */
export function codeReady(kind: 'totp' | 'recovery' | 'password', value: string): boolean {
  if (kind === 'totp') return /^\d{6}$/.test(value);
  return value.trim().length >= (kind === 'recovery' ? 6 : 1);
}
