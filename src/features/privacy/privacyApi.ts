import { supportApi } from '../support/supportApi';

export interface DataProcessor {
  name:      string;
  purpose:   string;
  data:      string;
  location?: string | null;
}

export interface AiProviderModels {
  provider: string;
  models:   string[];
}

export interface PrivacyProcessors {
  processors:       DataProcessor[];
  ai_providers:     AiProviderModels[];
  /** The effective OpenRouter `data_collection: deny` setting (contract phase3.md §6). */
  training_opt_out: boolean;
}

type RawModel = string | { name?: string | null; slug?: string | null };
interface RawProcessors {
  processors?:       DataProcessor[];
  ai_providers?:     { provider: string; models?: RawModel[] }[];
  training_opt_out?: boolean;
}

/**
 * Public `GET /api/privacy/processors` (G04, contract phase3.md §6): who processes user
 * data, built by the backend from config and the enabled `ai_models`. Lives on the
 * public support API: no session needed, and never a 401.
 */
export const privacyApi = supportApi.injectEndpoints({
  endpoints: (builder) => ({
    getPrivacyProcessors: builder.query<PrivacyProcessors, void>({
      query: () => '/privacy/processors',
      transformResponse: (r: RawProcessors): PrivacyProcessors => ({
        processors:   r.processors ?? [],
        ai_providers: (r.ai_providers ?? []).map((p) => ({
          provider: p.provider,
          models:   (p.models ?? [])
            .map((m) => (typeof m === 'string' ? m : m.name ?? m.slug ?? ''))
            .filter(Boolean),
        })),
        training_opt_out: r.training_opt_out === true,
      }),
      keepUnusedDataFor: 300,
    }),
  }),
});

export const { useGetPrivacyProcessorsQuery } = privacyApi;
