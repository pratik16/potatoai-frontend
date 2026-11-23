import { Info, Sparkles } from 'lucide-react';
import { useModelLookup } from '../useModelLookup';
import type { RouteReason } from '../../../types/chat.types';

export interface ModelAttributionProps {
  /** The slug of the model that answered. */
  model:           string | null | undefined;
  /** The API's name for it; preferred over the catalogue lookup. */
  modelName?:      string | null;
  /** What the user picked, including 'auto'. */
  requestedModel?: string | null;
  routeReason?:    RouteReason | null;
  /** Pre-phase-2 replies: 'auto' when Auto routed the turn. */
  routedFrom?:     string | null;
  questionType?:   string | null;
}

/**
 * G01 (contract phase2.md §2): every reply names the model that answered it, Auto
 * replies say so, and a swap the user didn't ask for (vision_swap, fallback) gets a
 * visible note. Same component for a settled reply (message fields) and the live one
 * (the `model_route` frame, or the polled message while recovering).
 */
export function ModelAttribution({
  model, modelName, requestedModel, routeReason, routedFrom, questionType,
}: ModelAttributionProps) {
  const lookup = useModelLookup();
  const answered = lookup(model);
  if (!model || !answered) return null;

  const name   = modelName || answered.name;
  const isAuto = routeReason === 'auto' || requestedModel === 'auto' || (!routeReason && routedFrom === 'auto');
  const swapped = routeReason === 'vision_swap' || routeReason === 'fallback';
  const picked  = requestedModel === 'auto'
    ? 'the model Auto picked'
    : (lookup(requestedModel)?.name ?? 'the model you picked');

  return (
    <>
      <div className="mb-1 flex flex-wrap items-center gap-2" data-testid="reply-model">
        <span className="text-xs font-medium" style={{ color: answered.colour }}>
          PotatoChat
        </span>
        <span className="rounded bg-surface-3 px-1.5 py-0.5 text-xs text-gray-400" data-testid="reply-model-name">
          {name}
        </span>
        {isAuto && (
          <span
            className="flex items-center gap-1 rounded bg-potato-500/10 px-1.5 py-0.5 text-xs text-potato-500"
            title={questionType ? `Auto classified this as: ${questionType}` : 'Routed by Auto'}
            data-testid="reply-model-auto"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Auto
          </span>
        )}
      </div>
      {swapped && (
        <p
          role="note"
          data-testid="reply-route-note"
          data-reason={routeReason}
          className="mb-2 flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--color-warning-bg)', color: 'var(--color-warning-text)' }}
        >
          <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {routeReason === 'vision_swap'
              // Swapped because the picked model can't see images, or because the
              // "lightweight model for images" setting is on: true in both cases.
              ? `Answered by ${name}, which reads the image in this message, instead of ${picked}.`
              : `Answered by ${name} instead of ${picked}, which can't handle this request.`}
          </span>
        </p>
      )}
    </>
  );
}
