import { memo, useEffect, useMemo, useState } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { katexSlot, mathSlot, needsCode, needsMath, prismSlot, type LazySlot } from './lazyModules';
import { CodeBlock, TableFrame } from './CodeBlock';

type MarkdownProps = React.ComponentProps<typeof ReactMarkdown>;
type PluginList = NonNullable<MarkdownProps['remarkPlugins']>;

const BASE_REMARK: PluginList = [remarkGfm];
const NO_REHYPE: PluginList = [];

/** The slot's module once loaded; triggers the load when `needed`. A failed load leaves plain text. */
function useLazySlot<T>(s: LazySlot<T>, needed: boolean): T | null {
  const [value, setValue] = useState<T | null>(s.value);
  useEffect(() => {
    if (!needed || value) return;
    let alive = true;
    s.load().then((m) => { if (alive) setValue(m); }).catch(() => { /* render without it */ });
    return () => { alive = false; };
  }, [s, needed, value]);
  return value;
}

interface Props {
  content: string;
  /**
   * `typeset`: KaTeX (Math rendering on). `source`: $…$ shown verbatim as code (Math
   * rendering off). `none`: not parsed at all, the reply being streamed (cheaper per token).
   */
  math?:   'typeset' | 'source' | 'none';
}

/**
 * Markdown for chat replies. GFM always; maths (remark-math, KaTeX) and code
 * highlighting (Prism) are separate chunks fetched only when this text needs them
 * (A10/U11). Until a chunk arrives the text renders plainly, then re-renders in place.
 */
export const Markdown = memo(function Markdown({ content, math: mathMode = 'typeset' }: Props) {
  const hasMath = mathMode !== 'none' && needsMath(content);
  const math    = mathMode === 'typeset';
  const hasCode = needsCode(content);
  const mathMod  = useLazySlot(mathSlot, hasMath);
  const katexMod = useLazySlot(katexSlot, hasMath && math);
  const prismMod = useLazySlot(prismSlot, hasCode);

  const remarkPlugins = useMemo<PluginList>(
    () => (hasMath && mathMod ? [remarkGfm, mathMod.remarkMath] : BASE_REMARK),
    [hasMath, mathMod],
  );
  const rehypePlugins = useMemo<PluginList>(
    () => (hasMath && math && mathMod && katexMod ? (katexMod.REHYPE_KATEX as unknown as PluginList) : NO_REHYPE),
    [hasMath, math, mathMod, katexMod],
  );

  const components = useMemo<Components>(() => {
    const frames: Components = { pre: CodeBlock, table: TableFrame };
    if (!prismMod) return frames;
    return {
      ...frames,
      code({ className, children, node: _node, ...rest }) {
        const lang = /language-([\w+#-]+)/.exec(className ?? '')?.[1]?.toLowerCase();
        const text = typeof children === 'string' ? children : Array.isArray(children) ? children.join('') : null;
        // math-inline / math-display code spans (Math rendering off) stay as they are.
        const html = lang && text !== null && !lang.startsWith('math') ? prismMod.highlight(text.replace(/\n$/, ''), lang) : null;
        if (html === null) return <code className={className} {...rest}>{children}</code>;
        return <code className={className} {...rest} dangerouslySetInnerHTML={{ __html: html }} />;
      },
    };
  }, [prismMod]);

  return (
    <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins} components={components}>
      {content}
    </ReactMarkdown>
  );
});
