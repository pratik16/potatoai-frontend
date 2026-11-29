import { useGetCreditsQuery } from '../features/settings/settingsApi';
import { useAppSelector } from '../app/hooks';

/** The server's credit balance. There are no plans: credit packs are the only thing sold (phase4.md §8). */
export function useCredits() {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const { data } = useGetCreditsQuery(undefined, { skip: !isAuthenticated });

  return {
    balance: data?.balance ?? 0,
  };
}
