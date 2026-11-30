import { useEffect, useState } from 'react';

/** True while the media query matches; follows changes (resize, rotation). */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia(query).matches);

  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

/** Under 768px the sidebar is an overlay drawer (contract phase6.md §3). */
export const NARROW_QUERY = '(max-width: 767px)';
