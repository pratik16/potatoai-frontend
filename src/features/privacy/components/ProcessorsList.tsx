import { Button } from '../../../components/ui/Button';
import { Spinner } from '../../../components/ui/Spinner';
import { useAppSelector } from '../../../app/hooks';
import { isNetworkError } from '../../../utils/apiError';
import { useGetPrivacyProcessorsQuery } from '../privacyApi';

/**
 * Who processes user data, straight from `GET /api/privacy/processors` (contract
 * phase3.md §6), so the page can't drift from config. Loading, error, offline and
 * empty states all render.
 */
export function ProcessorsList() {
  const isOnline = useAppSelector((s) => s.ui.isOnline);
  const { data, isLoading, isError, error, isFetching, refetch } = useGetPrivacyProcessorsQuery();

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-gray-400" data-testid="processors-loading">
        <Spinner className="h-4 w-4" /> Loading the list of services…
      </div>
    );
  }

  if (isError || !data) {
    const offline = !isOnline || isNetworkError(error);
    return (
      <div role="alert" data-testid="processors-error" className="flex flex-wrap items-center gap-3 rounded-lg border border-surface-3 bg-surface-1 p-4 text-sm text-gray-300">
        {offline ? "You're offline, so the list of services can't load." : "Couldn't load the list of services."}
        <Button type="button" size="sm" variant="secondary" onClick={() => refetch()} loading={isFetching} className="min-h-11 sm:min-h-0">
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6" data-testid="processors">
      <div>
        <h3 className="mb-2 text-sm font-semibold text-white">Services we use</h3>
        {data.processors.length === 0 ? (
          <p className="text-sm text-gray-400">No outside services are listed.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2" data-testid="processor-list">
            {data.processors.map((p) => (
              <li key={p.name} className="rounded-lg border border-surface-3 bg-surface-1 p-4">
                <p className="text-sm font-medium text-white">{p.name}</p>
                <p className="mt-1 text-sm text-gray-400">{p.purpose}</p>
                <p className="mt-2 text-xs text-gray-500"><span className="text-gray-400">Data:</span> {p.data}</p>
                {p.location && <p className="mt-1 text-xs text-gray-500"><span className="text-gray-400">Where:</span> {p.location}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-sm font-semibold text-white">AI models</h3>
        <p className="mb-3 text-sm text-gray-400" data-testid="ai-providers-intro">
          Your messages, and the files you attach, are sent to the company that runs the model you pick
          (or the one Auto picks) so it can write the reply.
          {data.training_opt_out && (
            <> Requests that go through OpenRouter ask it to use only providers that, under OpenRouter&apos;s
            data policies, do not keep or train on your data.</>
          )}
        </p>
        {data.ai_providers.length === 0 ? (
          <p className="text-sm text-gray-400">No AI models are switched on right now.</p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="ai-provider-list">
            {data.ai_providers.map((p) => (
              <li key={p.provider} className="rounded-lg border border-surface-3 bg-surface-1 px-4 py-3">
                <p className="text-sm font-medium text-white">
                  {p.label}
                  {p.via && p.provider.toLowerCase() !== 'openrouter' && <span className="font-normal text-gray-500">{p.via === 'openrouter' ? ' · through OpenRouter' : ' · called directly'}</span>}
                </p>
                {p.models.length > 0 && <p className="mt-0.5 break-words text-xs text-gray-500">{p.models.join(', ')}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
