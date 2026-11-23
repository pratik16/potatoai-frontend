import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useAppSelector } from '../../../app/hooks';
import { ThinkingBlock } from './ThinkingBlock';
import { ModelAttribution } from './ModelAttribution';
import { useModelLookup } from '../useModelLookup';

const REMARK_PLUGINS = [remarkGfm];

/** The reply being written: live from the SSE stream, or polled while recovering (F001). */
export function TypingIndicator({ content, thinking }: { content: string; thinking: string }) {
  const selected = useAppSelector((s) => s.chat.selectedModel);
  // G01: the `model_route` frame (any route but a manual pick), or the polled message's
  // fields. Until then a manual pick is the model answering; Auto names nobody yet.
  const routed = useAppSelector((s) => s.streaming.routedModel);
  const lookup = useModelLookup();

  const model  = routed?.model ?? (selected === 'auto' ? null : selected);
  const info   = lookup(model);
  const colour = routed?.colour_hex ?? info?.colour ?? '#7c3aed';
  const letter = (routed?.model_name ?? info?.name ?? 'AI')[0];

  return (
    <div className="group mb-6 flex gap-3" data-testid="live-reply">
      <div
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
        style={{ backgroundColor: colour }}
        aria-hidden="true"
      >
        {letter}
      </div>

      <div className="max-w-[75%]">
        <ModelAttribution
          model={model}
          modelName={routed?.model_name}
          requestedModel={routed ? (routed.requested_model ?? (routed.route_reason ? null : 'auto')) : selected}
          routeReason={routed?.route_reason ?? null}
          questionType={routed?.question_type}
        />

        {thinking && <ThinkingBlock content={thinking} />}

        {content ? (
          <div className="prose prose-invert prose-sm max-w-none">
            <ReactMarkdown remarkPlugins={REMARK_PLUGINS}>{content}</ReactMarkdown>
          </div>
        ) : (
          <div className="flex items-center gap-1 py-2" aria-label="Writing a reply" role="img">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="h-2 w-2 rounded-full bg-gray-500 animate-bounce"
                style={{ animationDelay: `${i * 150}ms` }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
