import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react';
import { Check, Copy } from 'lucide-react';
import type { ExtraProps } from 'react-markdown';

type PreProps = ComponentPropsWithoutRef<'pre'> & ExtraProps;

/** The fence's language, from its <code class="language-…"> child. */
function languageOf(node: PreProps['node']): string | null {
  const code = node?.children?.[0];
  if (!code || code.type !== 'element') return null;
  const cls = code.properties?.className;
  const list = Array.isArray(cls) ? cls.map(String) : typeof cls === 'string' ? cls.split(/\s+/) : [];
  const lang = list.find((c) => c.startsWith('language-'))?.slice('language-'.length);
  return lang || null;
}

/**
 * A fenced code block (contract phase6.md §1 "code block"): a header with the language and
 * "Copy code", over the code. Copies the text as shown, without the highlighting markup.
 */
export function CodeBlock({ node, children, ...rest }: PreProps) {
  const preRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null);
  const lang = languageOf(node);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(preRef.current?.innerText.replace(/\n$/, '') ?? '');
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  };

  return (
    <div className="code-frame overflow-hidden rounded-[14px] border border-line" data-testid="code-block">
      <div className="flex items-center justify-between gap-2 bg-code-header pl-3.5 pr-1 text-xs text-fg-secondary">
        <span className="truncate font-sans">{lang ?? 'code'}</span>
        <button
          type="button"
          onClick={() => { void copy(); }}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2.5 font-sans text-xs text-fg hover:bg-surface-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-potato-500 [@media(pointer:coarse)]:min-h-11"
        >
          {copied === 'yes'
            ? <Check className="h-3.5 w-3.5" aria-hidden="true" />
            : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          {copied === 'yes' ? 'Copied' : copied === 'failed' ? "Couldn't copy" : 'Copy code'}
        </button>
        <span className="sr-only" role="status">{copied === 'yes' ? 'Code copied' : ''}</span>
      </div>
      <pre ref={preRef} {...rest}>{children}</pre>
    </div>
  );
}

/** A table that scrolls sideways inside its own frame on a phone, never the page. */
export function TableFrame({ node: _node, ...rest }: ComponentPropsWithoutRef<'table'> & ExtraProps) {
  return (
    <div className="table-frame overflow-x-auto rounded-xl border border-line">
      <table {...rest} />
    </div>
  );
}
