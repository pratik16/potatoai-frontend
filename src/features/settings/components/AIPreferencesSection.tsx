import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { updateUser } from '../../auth/authSlice';
import { showToast } from '../../../app/uiSlice';
import { useUpdateSettingsMutation as useUpdateProfileMutation } from '../settingsApi';
import type { User } from '../../../types/auth.types';
import { ToggleRow } from './ToggleRow';

type ToggleKey = 'lightweight_image_model' | 'show_token_count' | 'math_rendering';

/**
 * Only settings the app actually honours are shown (replica A03). Extended thinking,
 * Mermaid and Streaming had no effect anywhere, so they are hidden; their stored keys
 * and the API that accepts them are left alone. Memory has its own section (phase 4 §5).
 */
export function AIPreferencesSection() {
  const dispatch = useAppDispatch();
  const user     = useAppSelector((s) => s.auth.user);
  const [update] = useUpdateProfileMutation();

  // Optimistic, with rollback: the switch must not claim a setting the server didn't save.
  const toggle = async (key: ToggleKey, val: boolean) => {
    const previous = user?.[key];
    dispatch(updateUser({ [key]: val } as Partial<User>));
    try {
      await update({ [key]: val }).unwrap();
    } catch {
      dispatch(updateUser({ [key]: previous } as Partial<User>));
      dispatch(showToast({ message: "Couldn't save that setting. Please try again.", type: 'error' }));
    }
  };

  if (!user) return null;

  return (
    <div>
      <h2 className="text-lg font-semibold text-white">AI Preferences</h2>
      <p className="mb-6 text-sm text-gray-400">Customise how AI models respond to you.</p>

      <div className="rounded-xl border border-surface-3 bg-surface-1 p-5">
        <ToggleRow
          label="Lightweight model for images"
          desc="Reads image attachments with a low-cost model. Off, one image can cost ~40× more credits."
          checked={user.lightweight_image_model}
          onChange={(v) => toggle('lightweight_image_model', v)}
        />
        <ToggleRow
          label="Show token count"
          desc="Show how many tokens each reply used and what it cost in credits."
          checked={user.show_token_count === true}
          onChange={(v) => toggle('show_token_count', v)}
        />
        <ToggleRow
          label="Math rendering"
          desc="Typeset LaTeX maths. Off, the formula source is shown as plain text."
          checked={user.math_rendering !== false}
          onChange={(v) => toggle('math_rendering', v)}
        />
      </div>
    </div>
  );
}
