import { Pin } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { fillComposer } from '../../../app/uiSlice';
import { useGetPinnedPromptsQuery } from '../../prompts/promptsApi';
import { STARTER_DEFAULTS, type StarterCard } from '../starterPrompts';

/**
 * U09 (contract phase5.md §4): up to 4 cards under the composer on an empty new chat (2×2,
 * Phase 6). The
 * user's pinned prompts come first (most recent first), topped up with the built-in
 * defaults. A click fills the composer and never sends.
 *
 * The defaults render at once; pinned prompts replace them when the list arrives. On an
 * error or offline the defaults stay, with no error shown (the prompts are a convenience).
 */
export function StarterPrompts() {
  const dispatch    = useAppDispatch();
  const signedIn    = useAppSelector((s) => s.auth.isAuthenticated);
  const hasMessages = useAppSelector((s) => s.chat.activeMessages.length > 0 || s.streaming.isStreaming);
  const { data: pinned } = useGetPinnedPromptsQuery(undefined, { skip: !signedIn });

  if (hasMessages) return null;

  const cards: StarterCard[] = [
    ...(pinned ?? []).map((p) => ({
      id: `pinned-${p.id}`, title: p.title, body: p.content, pinned: true,
      hint: p.content.replace(/\s+/g, ' ').trim(),
    })),
    ...STARTER_DEFAULTS,
  ].slice(0, 4);

  return (
    <section aria-label="Starter prompts" className="w-full" data-testid="starter-prompts">
      <ul className="grid grid-cols-2 gap-2.5">
        {cards.map((c) => {
          const hintId = `starter-hint-${c.id}`;
          return (
            // The button stretches over the whole card (after:inset-0), so the hint line is
            // part of the click target but not of the button's name: it describes it instead.
            <li key={c.id} className="relative flex min-h-16 min-w-0 flex-col justify-center gap-0.5 rounded-2xl border border-line px-4 py-3 transition-colors hover:bg-surface-2">
              <button
                type="button"
                onClick={() => dispatch(fillComposer(c.body))}
                data-testid="starter-card"
                data-pinned={c.pinned || undefined}
                aria-describedby={hintId}
                title={c.pinned ? `Pinned prompt: ${c.title}` : c.title}
                className="min-w-0 break-words text-left sm:truncate text-sm font-medium text-fg after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-potato-500"
              >
                {c.pinned && <Pin className="mr-1.5 inline h-3.5 w-3.5 align-[-2px] text-fg-secondary" aria-hidden="true" />}
                {c.pinned && <span className="sr-only">Pinned: </span>}
                {c.title}
              </button>
              <span id={hintId} className="min-w-0 line-clamp-2 text-[13px] sm:line-clamp-1 text-fg-secondary">{c.hint}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
