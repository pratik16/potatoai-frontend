import { CalendarDays, FileText, Lightbulb, Mail, Pin } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { fillComposer } from '../../../app/uiSlice';
import { useGetPinnedPromptsQuery } from '../../prompts/promptsApi';
import { STARTER_DEFAULTS, type StarterCard } from '../starterPrompts';

const ICONS = { concept: Lightbulb, email: Mail, summary: FileText, week: CalendarDays } as const;

/**
 * U09 (contract phase5.md §4): up to 4 cards above the composer on an empty new chat. The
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
    ...(pinned ?? []).map((p) => ({ id: `pinned-${p.id}`, title: p.title, body: p.content, pinned: true })),
    ...STARTER_DEFAULTS,
  ].slice(0, 4);

  return (
    <section aria-label="Starter prompts" className="mt-3" data-testid="starter-prompts">
      <ul className="grid grid-cols-2 gap-2">
        {cards.map((c) => {
          const Icon = c.pinned ? Pin : ICONS[c.icon ?? 'concept'];
          return (
            <li key={c.id} className="min-w-0">
              <button
                type="button"
                onClick={() => dispatch(fillComposer(c.body))}
                data-testid="starter-card"
                data-pinned={c.pinned || undefined}
                title={c.pinned ? `Pinned prompt: ${c.title}` : c.title}
                className="flex h-full min-h-11 w-full items-start gap-2 rounded-xl border border-surface-3 bg-surface-1 px-3 py-2.5 text-left text-sm text-gray-300 transition-colors hover:border-potato-500 hover:bg-surface-2 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-potato-500" aria-hidden="true" />
                <span className="min-w-0 break-words line-clamp-2">
                  {c.pinned && <span className="sr-only">Pinned: </span>}
                  {c.title}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
