/**
 * The optional parts of the message renderer, each fetched once, on first need
 * (A10/U11, contract phase4.md §7). A reply with no maths and no code block loads none.
 */
import type * as MathPlugin from './mathPlugin';
import type * as KatexPlugin from './katexPlugin';
import type * as PrismHighlight from './prismHighlight';

type MathModule  = typeof MathPlugin;
type KatexModule = typeof KatexPlugin;
type PrismModule = typeof PrismHighlight;

export interface LazySlot<T> {
  value:   T | null;
  promise: Promise<T> | null;
  load:    () => Promise<T>;
}

function slot<T>(importer: () => Promise<T>): LazySlot<T> {
  const s: LazySlot<T> = {
    value: null,
    promise: null,
    load: () => {
      s.promise ??= importer()
        .then((m) => { s.value = m; return m; })
        // A failed chunk (offline, a deploy replaced it) may be retried on the next need.
        .catch((e) => { s.promise = null; throw e; });
      return s.promise;
    },
  };
  return s;
}

export const mathSlot:  LazySlot<MathModule>  = slot(() => import('./mathPlugin'));
export const katexSlot: LazySlot<KatexModule> = slot(() => import('./katexPlugin'));
export const prismSlot: LazySlot<PrismModule> = slot(() => import('./prismHighlight'));

/** remark-math's syntax: any `$`. Cheap enough to run on every render of a streaming reply. */
export const needsMath = (text: string): boolean => text.includes('$');

/** A fenced code block (``` or ~~~ at the start of a line). Inline `code` is never highlighted. */
export const needsCode = (text: string): boolean => /(^|\n)[ \t]*(```|~~~)/.test(text);
