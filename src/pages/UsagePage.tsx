import { useGetUsageQuery } from '../features/usage/usageApi';
import { StatsCard } from '../features/usage/components/StatsCard';
import { MessageBarChart } from '../features/usage/components/MessageBarChart';
import { ModelUsageChart } from '../features/usage/components/ModelUsageChart';
import { ActivityTable } from '../features/usage/components/ActivityTable';
import { Spinner } from '../components/ui/Spinner';
import { BuyCreditsSection } from '../features/billing/BuyCreditsSection';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function UsagePage() {
  useDocumentTitle('Usage — PotatoAIHub');
  const { data, isLoading } = useGetUsageQuery();

  return (
    <div className="flex flex-1 flex-col overflow-auto p-4 sm:p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-white">Usage &amp; Credits</h1>
      </div>

      {/* F038: first, so the out-of-credits links land on it. Independent of the usage stats loading. */}
      <BuyCreditsSection />

      <h2 className="mb-1 mt-8 text-lg font-semibold text-white">Usage</h2>
      {isLoading ? (
        <div className="flex justify-center py-10"><Spinner /></div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatsCard label="Total chats this month"   value={data?.stats.total_chats ?? 0} />
            <StatsCard label="Total messages sent"       value={data?.stats.total_messages ?? 0} />
            <StatsCard label="Credits used"              value={data?.stats.credits_used ?? 0} />
            <StatsCard label="Most used model"           value={data?.stats.most_used_model ?? '—'}    color="#F59E0B" />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
            <div className="min-w-0 lg:col-span-3">
              <MessageBarChart data={data?.daily_messages ?? []} />
            </div>
            <div className="min-w-0 lg:col-span-2">
              <ModelUsageChart data={data?.by_model ?? []} />
            </div>
          </div>

          <div className="mt-4">
            <ActivityTable />
          </div>
        </>
      )}
    </div>
  );
}
