import { useEffect, useId, useState, type FormEvent } from 'react';
import { clsx } from 'clsx';
import { AlertCircle, Check } from 'lucide-react';
import { useAppDispatch } from '../../../app/hooks';
import { showToast } from '../../../app/uiSlice';
import { useGetSettingsQuery, useUpdateSettingsMutation } from '../settingsApi';
import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { apiErrorMessage, apiFieldErrors, asApiError } from '../../../utils/apiError';
import type { CustomInstructions } from '../../../types/auth.types';

/** Contract phase2.md §5: each text is at most 1500 characters. */
const INSTRUCTIONS_MAX = 1500;

const EMPTY: CustomInstructions = { enabled: false, about_you: '', response_style: '' };

/** Characters as the API counts them (PHP mb_strlen: code points), so an emoji is 1, not 2. */
const charCount = (s: string) => [...s].length;

interface FieldProps {
  label:    string;
  hint:     string;
  value:    string;
  error?:   string;
  onChange: (v: string) => void;
  testId:   string;
}

function InstructionField({ label, hint, value, error, onChange, testId }: FieldProps) {
  const id        = useId();
  const hintId    = useId();
  const counterId = useId();
  const errorId   = useId();
  const count = charCount(value);
  const over  = count > INSTRUCTIONS_MAX;
  const near  = !over && count > INSTRUCTIONS_MAX * 0.9;
  const invalid = over || !!error;

  return (
    <div className="py-3">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-white">{label}</label>
        <span
          id={counterId}
          data-testid={`${testId}-counter`}
          className={clsx('shrink-0 text-xs tabular-nums', over ? 'text-red-400' : near ? 'text-amber-400' : 'text-gray-500')}
        >
          {count}/{INSTRUCTIONS_MAX}
          <span className="sr-only"> characters</span>
        </span>
      </div>
      <p id={hintId} className="mb-2 text-xs text-gray-500">{hint}</p>
      <textarea
        id={id}
        data-testid={testId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={5}
        aria-invalid={invalid || undefined}
        aria-describedby={clsx(hintId, counterId, (error || over) && errorId)}
        className={clsx(
          'w-full resize-y rounded-lg border bg-surface-2 px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-potato-500',
          invalid ? 'border-red-500' : 'border-surface-3 focus:border-potato-500',
        )}
      />
      {(error || over) && (
        <p id={errorId} className="mt-1 flex items-center gap-1 text-xs text-red-400" data-testid={`${testId}-error`}>
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {error ?? `${count - INSTRUCTIONS_MAX} characters over the limit.`}
        </p>
      )}
    </div>
  );
}

/**
 * F035 (contract phase2.md §5): text the assistant gets on every turn, after the global
 * system prompt and before the project or chat prompt. Saved with one button; the server
 * is the validator (422 VALIDATION_ERROR), and its field errors are shown inline.
 */
export function CustomInstructionsSection() {
  const dispatch = useAppDispatch();
  const { data, isLoading, isError, refetch, isFetching } = useGetSettingsQuery();
  const [update, { isLoading: saving }] = useUpdateSettingsMutation();
  const switchLabelId = useId();
  const switchDescId  = useId();

  const saved = data?.custom_instructions ?? EMPTY;
  const [form, setForm] = useState<CustomInstructions>(saved);
  const [errors, setErrors] = useState<{ about_you?: string; response_style?: string; form?: string }>({});
  const [justSaved, setJustSaved] = useState(false);

  // Load (and reload after a save) from the server copy.
  useEffect(() => {
    if (data) setForm({ ...EMPTY, ...data.custom_instructions });
  }, [data]);

  const dirty = form.enabled !== saved.enabled
    || form.about_you !== (saved.about_you ?? '')
    || form.response_style !== (saved.response_style ?? '');

  const set = (patch: Partial<CustomInstructions>) => {
    setForm((f) => ({ ...f, ...patch }));
    setJustSaved(false);
    setErrors((e) => ({
      ...e,
      form: undefined,
      ...('about_you' in patch ? { about_you: undefined } : {}),
      ...('response_style' in patch ? { response_style: undefined } : {}),
    }));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    try {
      await update({ custom_instructions: form }).unwrap();
      setJustSaved(true);
    } catch (err) {
      const { status, data: body } = asApiError(err);
      if (status === 422 && body?.code === 'VALIDATION_ERROR') {
        const fields = apiFieldErrors(err);
        const about = fields['custom_instructions.about_you'];
        const style = fields['custom_instructions.response_style'];
        setErrors({
          about_you:      about,
          response_style: style,
          form:           about || style ? undefined : apiErrorMessage(err, 'Please check these instructions and try again.'),
        });
        return;
      }
      dispatch(showToast({ message: "Couldn't save your instructions. Please try again.", type: 'error' }));
    }
  };

  return (
    <div>
      <h2 className="text-lg font-semibold text-white">Custom instructions</h2>
      <p className="mb-6 text-sm text-gray-400">
        Tell PotatoChat about yourself and how you like answers. They apply to every chat.
      </p>

      {isLoading ? (
        <div className="flex justify-center py-10" role="status" aria-label="Loading custom instructions">
          <Spinner className="h-6 w-6" />
        </div>
      ) : isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-surface-3 bg-surface-1 p-5 text-sm text-gray-300">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          <span className="flex-1">Couldn&apos;t load your instructions.</span>
          <Button variant="secondary" size="sm" onClick={() => refetch()} disabled={isFetching}>Try again</Button>
        </div>
      ) : (
        <form
          onSubmit={onSubmit}
          noValidate
          aria-label="Custom instructions"
          className="rounded-xl border border-surface-3 bg-surface-1 p-5"
        >
          <div className="flex items-center justify-between gap-4 border-b border-surface-3 pb-3">
            <div>
              <p id={switchLabelId} className="text-sm font-medium text-white">Use custom instructions</p>
              <p id={switchDescId} className="text-xs text-gray-500">Off keeps the text below but stops sending it.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.enabled}
              aria-labelledby={switchLabelId}
              aria-describedby={switchDescId}
              onClick={() => set({ enabled: !form.enabled })}
              className={`h-5 w-9 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 focus-visible:ring-offset-2 ${form.enabled ? 'bg-potato-600' : 'bg-surface-3'}`}
            >
              <span className={`block h-4 w-4 translate-x-0.5 rounded-full shadow transition-transform ${form.enabled ? "translate-x-4 bg-on-primary" : "bg-[#ffffff]"}`} />
            </button>
          </div>

          <InstructionField
            label="About you"
            hint="Your work, what you know, anything that helps it pitch answers right."
            value={form.about_you}
            error={errors.about_you}
            onChange={(v) => set({ about_you: v })}
            testId="ci-about"
          />
          <InstructionField
            label="How should it respond"
            hint="Tone, length, format: for example “short answers, British spelling, code in TypeScript”."
            value={form.response_style}
            error={errors.response_style}
            onChange={(v) => set({ response_style: v })}
            testId="ci-style"
          />

          {errors.form && (
            <p role="alert" className="mb-3 flex items-center gap-1 text-sm text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> {errors.form}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <span role="status" className="text-xs text-gray-400">
              {justSaved && !dirty && (
                <span className="inline-flex items-center gap-1" data-testid="ci-saved">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" /> Saved
                </span>
              )}
            </span>
            <Button type="submit" disabled={!dirty || saving} aria-busy={saving || undefined}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
