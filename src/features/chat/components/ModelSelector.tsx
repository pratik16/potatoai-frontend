import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Sparkles } from 'lucide-react';
import { clsx } from 'clsx';
import { useAppDispatch, useAppSelector } from '../../../app/hooks';
import { Spinner } from '../../../components/ui/Spinner';
import { setModel } from '../chatSlice';
import { useGetModelsQuery } from '../chatApi';
import { isTextModel, isAutoModel } from '../../../utils/modelConfig';
import type { AiModel } from '../../../types/model.types';

const FALLBACK_COLOUR = '#8b5cf6';
const TOP_N = 4;

/**
 * The model picker. Phase 6: it sits at the left of the chat's top bar ("Auto" + chevron,
 * 17px semibold) and opens downwards.
 */
export function ModelSelector() {
  const dispatch      = useAppDispatch();
  const selectedModel = useAppSelector((s) => s.chat.selectedModel);
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // `GET /api/models` already filters on is_active, so this list is what admin
  // has switched on — but since the image catalogue it also carries image models,
  // which the chat stream cannot drive and which are billed per image. Keep only
  // the text ones.
  //
  // `isTextModel` treats a MISSING `type` as text on purpose: the API change that
  // adds the field deploys separately from this bundle, and a filter that
  // required it would leave every user with an empty picker for the length of
  // that skew. Absent = the pre-split world, where everything was a chat model.
  const { data: allModels, isLoading, isError } = useGetModelsQuery();
  // `GET /api/models` already sorts the synthetic Auto row first (sort_order -1),
  // so `models` keeps that order — Auto stays first through the split below too.
  const models = useMemo(() => allModels?.filter(isTextModel), [allModels]);
  const autoModel  = useMemo(() => models?.find(isAutoModel), [models]);
  const realModels = useMemo(() => models?.filter((m) => !isAutoModel(m)), [models]);

  const current = models?.find((m) => m.slug === selectedModel);

  // Self-heal a stale selection: chatSlice seeds `selectedModel` with DEFAULT_MODEL
  // ('auto') before this query resolves, and an admin can disable the model a user
  // had picked. Either way we quietly fall back to the first live model — no error
  // surfaced. 'auto' is never "stale" on its own: as long as the API is still
  // offering the Auto row, keep it selected instead of stomping it on every
  // mount/refetch.
  useEffect(() => {
    if (!models || models.length === 0) return;
    if (selectedModel === 'auto' && autoModel) return;
    if (models.some((m) => m.slug === selectedModel)) return;
    dispatch(setModel(models[0].slug));
  }, [models, autoModel, selectedModel, dispatch]);

  // Collapse the "More models" expansion whenever the panel closes.
  useEffect(() => {
    if (!open) setShowAll(false);
  }, [open]);

  if (isLoading) {
    return (
      <div
        className="flex min-h-11 items-center gap-2 px-3 text-sm text-fg-secondary"
        aria-busy="true"
      >
        <Spinner className="h-3 w-3 border" />
        <span>Loading models…</span>
      </div>
    );
  }

  if (isError || !models || models.length === 0) {
    return (
      <div className="flex min-h-11 items-center gap-2 px-3 text-sm text-fg-secondary">
        <span>{isError ? 'Models unavailable' : 'No models available'}</span>
      </div>
    );
  }

  // `current` can be momentarily undefined between the fetch landing and the
  // self-heal effect committing; show the model we are about to switch to.
  const active = current ?? models[0];

  // Top-N real models, with the active selection spliced in if it fell outside
  // the top N — otherwise picking a model from "More models" would make its own
  // checkmark disappear the next time the panel opens collapsed. Auto is exempt:
  // it's pinned in its own row above and never lives in `allReal`.
  const allReal = realModels ?? [];
  const hasMore = allReal.length > TOP_N;
  const topModels = allReal.slice(0, TOP_N);
  const activeReal = allReal.find((m) => m.slug === active.slug);
  const activeInTop = topModels.some((m) => m.slug === active.slug);
  const visibleRealModels =
    showAll || !hasMore
      ? allReal
      : activeInTop || !activeReal
        ? topModels
        : [...topModels.slice(0, TOP_N - 1), activeReal];

  return (
    <div
      className="relative min-w-0"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); triggerRef.current?.focus(); }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Model: ${active.name}`}
        data-testid="model-picker"
        className="flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-[10px] px-3 text-[17px] font-semibold text-fg hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
      >
        <span className="truncate">{active.name}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-fg-secondary" aria-hidden="true" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div
            role="listbox"
            aria-label="Models"
            className={clsx(
              'absolute left-0 top-full z-40 mt-1 w-[min(18rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-raised p-1.5 shadow-raised',
              showAll && 'max-h-[60vh] overflow-y-auto',
            )}
          >
            <p className="px-3 pb-1 pt-1.5 text-xs font-semibold text-fg-muted">Model</p>
            {autoModel && (
              <>
                <ModelOption model={autoModel} active={active.slug === autoModel.slug} onSelect={() => { dispatch(setModel(autoModel.slug)); setOpen(false); }} />
                <div className="my-1 border-t border-line" />
              </>
            )}
            {visibleRealModels.map((m) => (
              <ModelOption key={m.slug} model={m} active={active.slug === m.slug} onSelect={() => { dispatch(setModel(m.slug)); setOpen(false); }} />
            ))}
            {hasMore && !showAll && (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-sm text-fg-secondary hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
              >
                More models
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ModelOption({ model, active, onSelect }: { model: AiModel; active: boolean; onSelect: () => void }) {
  const auto = isAutoModel(model);
  const description = auto ? 'Picks the best model for each message' : model.description;

  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      onClick={onSelect}
      className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500"
    >
      {auto ? (
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-fg-secondary" aria-hidden="true" />
      ) : (
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: model.colour_hex || FALLBACK_COLOUR }}
        />
      )}
      <div className="text-left">
        <p className="font-medium text-fg">{model.name}</p>
        {description && <p className="text-xs text-fg-secondary">{description}</p>}
      </div>
      {active && <Check className="ml-auto h-4 w-4 shrink-0 text-fg" aria-hidden="true" />}
    </button>
  );
}
