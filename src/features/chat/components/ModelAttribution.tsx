import { Info } from 'lucide-react';
import { BrandMark } from '../../../components/BrandLogo';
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
 *
 * Phase 6 (contract phase6.md §2): one small line above the reply with the logo at 20px,
 * "Auto picked X for this question" for Auto, the model's name otherwise.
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
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-fg-secondary" data-testid="reply-model">
        <BrandMark size="sm" className="mr-0.5 rounded-full" />
        {isAuto ? (
          <>
            <span data-testid="reply-model-auto" title={questionType ? `Auto classified this as: ${questionType}` : 'Routed by Auto'}>
              Auto picked
            </span>
            <span data-testid="reply-model-name" className="font-medium text-fg">{name}</span>
            <span>for this question</span>
          </>
        ) : (
          <span data-testid="reply-model-name" className="font-medium text-fg">{name}</span>
        )}
      </div>
      {swapped && (
        <p
          role="note"
          data-testid="reply-route-note"
          data-reason={routeReason}
          className="flex items-start gap-1.5 rounded-xl px-3 py-2 text-xs"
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
