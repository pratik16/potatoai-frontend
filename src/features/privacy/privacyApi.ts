import { supportApi } from '../support/supportApi';

export interface DataProcessor {
  name:      string;
  purpose:   string;
  data:      string;
  location?: string | null;
}

export interface AiProviderModels {
  /** A slug from `ai_models.provider`, e.g. `anthropic`. */
  provider: string;
  /** Display name for the slug. */
  label:    string;
  /** Backend notes §6: reached through OpenRouter, or called directly. */
  via:      'openrouter' | 'direct' | null;
  models:   string[];
}

const PROVIDER_NAMES: Record<string, string> = {
  anthropic: 'Anthropic', openai: 'OpenAI', google: 'Google', gemini: 'Google (Gemini)', openrouter: 'OpenRouter',
  qwen: 'Alibaba (Qwen)', alibaba: 'Alibaba (Qwen)', minimax: 'MiniMax', deepseek: 'DeepSeek',
  'meta-llama': 'Meta', meta: 'Meta', mistralai: 'Mistral', mistral: 'Mistral', 'x-ai': 'xAI', xai: 'xAI',
  moonshotai: 'Moonshot AI', 'z-ai': 'Zhipu (GLM)',
};
const providerLabel = (slug: string) =>
  PROVIDER_NAMES[slug.toLowerCase()] ?? slug.charAt(0).toUpperCase() + slug.slice(1);

export interface PrivacyProcessors {
  processors:       DataProcessor[];
  ai_providers:     AiProviderModels[];
  /** The effective OpenRouter `data_collection: deny` setting (contract phase3.md §6). */
  training_opt_out: boolean;
}

type RawModel = string | { name?: string | null; slug?: string | null };
interface RawProcessors {
  processors?:       DataProcessor[];
  ai_providers?:     { provider: string; via?: string | null; models?: RawModel[] }[];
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
          label:    providerLabel(p.provider),
          via:      p.via === 'openrouter' || p.via === 'direct' ? p.via : null,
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
