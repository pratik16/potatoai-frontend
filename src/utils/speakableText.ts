/**
 * U12 read aloud (contract phase5.md §5 and §5b): markdown into text worth hearing, and
 * that text into chunks a speech engine reads without being cut off.
 *
 * Pure and dependency-free on purpose: the React Native app mirrors these exact rules, so
 * keep it free of DOM, React and regex lookbehind (not every JS engine has it).
 *
 * Rules:
 *  - a code block (fenced ``` / ~~~, or indented) is announced as "Code block.", never spelled out
 *  - links read as their text, images as their alt text, bare URLs as "link"
 *  - inline code reads as its text; maths stays as its source
 *  - headings, list bullets, task boxes, quotes, bold/italic/strike marks, table pipes,
 *    horizontal rules and HTML tags are dropped
 *  - each line ends with a pause (a full stop is added where it has no end punctuation)
 */
export function toSpeakableText(markdown: string): string {
  let s = (markdown ?? '').replace(/\r\n?/g, '\n');
  // Fenced code blocks (``` or ~~~, closed or still open at the end).
  s = s.replace(/(^|\n)[ \t]*(```|~~~)[^\n]*\n[\s\S]*?(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g, '$1Code block.\n');
  // Indented code blocks: 4 spaces or a tab, at the start or after a blank line.
  s = s.replace(/(^|\n\n)(?: {4}|\t)[^\n]*(?:\n(?: {4}|\t)[^\n]*)*/g, '$1Code block.');
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');             // images -> alt text
  s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');               // links -> text
  s = s.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');              // reference links -> text
  s = s.replace(/<https?:\/\/[^>\s]+>/g, 'link');               // autolinks
  s = s.replace(/https?:\/\/[^\s)]+/g, 'link');                  // bare URLs
  s = s.replace(/<\/?[a-zA-Z][^>]*>/g, ' ');                     // HTML tags
  s = s.replace(/`([^`\n]+)`/g, '$1');                           // inline code -> its text
  s = s.replace(/^[ \t]{0,3}#{1,6}[ \t]+(.*?)[ \t#]*$/gm, '$1.'); // headings, with a pause
  s = s.replace(/^[ \t]*>[ \t]?/gm, '');                         // blockquotes
  s = s.replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/gm, ''); // bullets, numbers, task boxes
  s = s.replace(/^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)*\|?[ \t]*$/gm, ''); // table rule
  s = s.replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, '');   // horizontal rules
  s = s.replace(/^[ \t]*\|/gm, '').replace(/\|[ \t]*$/gm, '');   // table row edges
  s = s.replace(/[ \t]*\|[ \t]*/g, ', ');                        // table cells
  s = s.replace(/(\*\*|__)(\S(?:[\s\S]*?\S)?)\1/g, '$2');        // bold
  s = s.replace(/(^|[\s(])([*_])(\S(?:.*?\S)?)\2(?=[\s).,!?:;]|$)/gm, '$1$3'); // italics
  s = s.replace(/~~(\S(?:.*?\S)?)~~/g, '$1');                    // strikethrough
  // Each remaining line is a pause; add a full stop where it has no end punctuation.
  s = s.split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => (/[.!?:;,]["')\]]?$/.test(l) ? l : `${l}.`)).join(' ');
  return s.replace(/\s+/g, ' ').trim();
}

/** Chunks stay under this many characters (Chrome cuts a single utterance off after ~15s). */
export const MAX_SPEECH_CHUNK = 220;

/**
 * Sentence-sized pieces of at most `max` characters. Short sentences are joined so the
 * voice doesn't pause after every one; an over-long sentence splits at , ; : and then at
 * the last space before the limit.
 */
export function chunkForSpeech(text: string, max = MAX_SPEECH_CHUNK): string[] {
  const sentences = (text.match(/[^.!?]+(?:[.!?]+["')\]]*|$)/g) ?? []).map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];

  const splitLong = (piece: string) => {
    if (piece.length <= max) { out.push(piece); return; }
    // "a, b; c" -> ["a,", "b;", "c"], keeping the punctuation with its clause.
    const clauses = piece.split(/([,;:])\s+/).reduce<string[]>((acc, part, i, all) => {
      if (i % 2 === 0) acc.push(part + (all[i + 1] ?? ''));
      return acc;
    }, []);
    if (clauses.length > 1) { packInto(clauses); return; }
    let rest = piece;
    while (rest.length > max) {
      const space = rest.lastIndexOf(' ', max);
      const at = space > max / 2 ? space : max;
      out.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) out.push(rest);
  };

  const packInto = (parts: string[]) => {
    let buf = '';
    for (const p of parts) {
      if (buf && buf.length + 1 + p.length > max) { splitLong(buf); buf = ''; }
      buf = buf ? `${buf} ${p}` : p;
    }
    if (buf) splitLong(buf);
  };

  packInto(sentences);
  return out;
}
