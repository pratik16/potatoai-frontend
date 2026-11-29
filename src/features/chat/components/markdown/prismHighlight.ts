// Loaded only when a reply contains a fenced code block (A10/U11). Prism core ships
// markup, css, clike and javascript; the rest are the languages replies use most.
// Order matters: each component extends one loaded before it.
import Prism from 'prismjs';
import 'prismjs/components/prism-markup-templating';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-jsx';
import 'prismjs/components/prism-tsx';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-yaml';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-php';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-kotlin';
import 'prismjs/components/prism-go';
import 'prismjs/components/prism-rust';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-csharp';
import 'prismjs/components/prism-diff';
import 'prismjs/components/prism-markdown';

const ALIASES: Record<string, string> = {
  js: 'javascript', ts: 'typescript', py: 'python', sh: 'bash', shell: 'bash', zsh: 'bash',
  yml: 'yaml', html: 'markup', xml: 'markup', svg: 'markup', 'c++': 'cpp', cs: 'csharp',
  kt: 'kotlin', rs: 'rust', golang: 'go', md: 'markdown',
};

/**
 * Prism's HTML for `code` in `lang`, or null for a language it doesn't know (the block
 * then stays plain text). Prism escapes the source, so the result is safe to inject.
 */
export function highlight(code: string, lang: string): string | null {
  const name = ALIASES[lang] ?? lang;
  const grammar = Prism.languages[name];
  if (!grammar) return null;
  return Prism.highlight(code, grammar, name);
}
