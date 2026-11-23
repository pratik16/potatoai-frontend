import { useCallback } from 'react';
import { useAppSelector } from '../../app/hooks';
import { useGetModelsQuery } from './chatApi';
import { MODEL_COLORS, MODEL_NAMES, isAutoModel } from '../../utils/modelConfig';

const FALLBACK_COLOUR = '#7c3aed';

/**
 * Display name and colour for a model slug: the live catalogue first (`GET /api/models`,
 * already loaded by the model picker), then the static seed, then the slug itself.
 * Skipped without a session, so the public shared-chat page never calls an authed API.
 */
export function useModelLookup() {
  const token = useAppSelector((s) => s.auth.token);
  const { data: models } = useGetModelsQuery(undefined, { skip: !token });

  return useCallback((slug: string | null | undefined) => {
    if (!slug) return null;
    const live = models?.find((m) => m.slug === slug);
    if (slug === 'auto' || (live && isAutoModel(live))) return { name: 'Auto', colour: live?.colour_hex ?? FALLBACK_COLOUR };
    return {
      name:   live?.name ?? MODEL_NAMES[slug] ?? slug,
      colour: live?.colour_hex ?? MODEL_COLORS[slug] ?? FALLBACK_COLOUR,
    };
  }, [models]);
}
