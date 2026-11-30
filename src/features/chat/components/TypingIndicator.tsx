import { useAppSelector } from '../../../app/hooks';
import { ThinkingBlock } from './ThinkingBlock';
import { ModelAttribution } from './ModelAttribution';
import { Markdown } from './markdown/Markdown';

/** The reply being written: live from the SSE stream, or polled while recovering (F001). */
export function TypingIndicator({ content, thinking }: { content: string; thinking: string }) {
  const selected = useAppSelector((s) => s.chat.selectedModel);
  // G01: the `model_route` frame (any route but a manual pick), or the polled message's
  // fields. Until then a manual pick is the model answering; Auto names nobody yet.
  const routed = useAppSelector((s) => s.streaming.routedModel);

  const model  = routed?.model ?? (selected === 'auto' ? null : selected);

  return (
    <article className="group mb-7 flex min-w-0 flex-col gap-3" data-testid="live-reply" aria-busy="true">
      <ModelAttribution
        model={model}
        modelName={routed?.model_name}
        requestedModel={routed ? (routed.requested_model ?? (routed.route_reason ? null : 'auto')) : selected}
        routeReason={routed?.route_reason ?? null}
        questionType={routed?.question_type}
      />

      {thinking && <ThinkingBlock content={thinking} />}

      {content ? (
        <div className="prose prose-invert max-w-none text-[15px] leading-[1.65] prose-p:my-0 [&>*]:mb-0 [&>*+*]:mt-3">
          <Markdown content={content} math="none" />
        </div>
      ) : (
        <div className="flex items-center gap-1 py-2" aria-label="Writing a reply" role="img">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-2 w-2 animate-bounce rounded-full bg-fg-secondary motion-reduce:animate-none"
              style={{ animationDelay: `${i * 150}ms` }}
            />
          ))}
        </div>
      )}
    </article>
  );
}
