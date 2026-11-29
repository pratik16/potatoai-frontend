// Loaded only when a reply contains maths and Math rendering is on (A10/U11): KaTeX and
// its stylesheet are most of the old message chunk.
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';

export const REHYPE_KATEX = [[rehypeKatex, { throwOnError: false }]] as const;
