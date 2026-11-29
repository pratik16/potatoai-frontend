import { forwardRef } from 'react';
import { Input } from '../../../../components/ui/Input';

interface CodeInputProps {
  id:        string;
  label:     string;
  value:     string;
  onChange:  (value: string) => void;
  error?:    string;
  /** Recovery codes are letters and a dash; authenticator codes are 6 digits. */
  kind?:     'totp' | 'recovery' | 'password';
}

/** One field for the three ways to prove it's you: app code, recovery code, password. */
export const CodeInput = forwardRef<HTMLInputElement, CodeInputProps>(function CodeInput(
  { id, label, value, onChange, error, kind = 'totp' },
  ref,
) {
  if (kind === 'password') {
    return (
      <Input
        ref={ref} id={id} label={label} type="password" autoComplete="current-password"
        value={value} onChange={(e) => onChange(e.target.value)} error={error}
        aria-invalid={!!error || undefined}
      />
    );
  }
  if (kind === 'recovery') {
    return (
      <Input
        ref={ref} id={id} label={label} autoComplete="one-time-code" autoCapitalize="none" spellCheck={false}
        placeholder="xxxxx-xxxxx" value={value} onChange={(e) => onChange(e.target.value)} error={error}
        aria-invalid={!!error || undefined} className="font-mono"
      />
    );
  }
  return (
    <Input
      ref={ref} id={id} label={label} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*"
      placeholder="123456" value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      error={error} aria-invalid={!!error || undefined} className="font-mono tracking-[0.3em]"
    />
  );
});
