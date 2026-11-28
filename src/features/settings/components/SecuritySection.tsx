import { TwoFactorPanel } from './security/TwoFactorPanel';
import { SessionsPanel } from './security/SessionsPanel';

/** Settings > Security (A14 / A07, contract phase3.md §1). */
export function SecuritySection() {
  return (
    <div>
      <h2 className="text-lg font-semibold text-white">Security</h2>
      <p className="mb-6 text-sm text-gray-400">Two-step sign-in and the devices signed in to your account.</p>
      <div className="flex flex-col gap-4">
        <TwoFactorPanel />
        <SessionsPanel />
      </div>
    </div>
  );
}
