import type { AstNode } from './markdown.parser.js';

// Only pass root children here. A Markdown HTML block can also contain prose
// or several adjacent comments on its last line. Never consume that whole span.
export const authorControl = (node: AstNode) => {
  if (node.type !== 'html') return;
  const value = node.value?.trim() ?? '';
  const close = value.indexOf('-->');
  if (close >= 0 && close + 3 !== value.length) return;
  if (value === '<!-- @public -->') return { kind: 'public' } as const;
  if (/^<!-- mdcomposer:meta(?:\s|-->|$)/.test(value)) {
    return { kind: close < 0 ? 'incomplete-metadata' : 'metadata' } as const;
  }
  const excerpt = /^<!--[ \t]*@excerpt\(([a-zA-Z][a-zA-Z0-9_.-]*)\)[ \t]*-->$/.exec(value);
  if (excerpt) return { kind: 'excerpt', name: excerpt[1] } as const;
  if (/^<!--[ \t]*@endexcerpt[ \t]*-->$/.test(value)) return { kind: 'endexcerpt' } as const;
  if (/^<!--\s*@(?:end)?excerpt(?=[(\s]|-->|$)/.test(value)) return { kind: 'invalid-excerpt' } as const;
};

export const generatedMarker = (value: string) =>
  /^<!--\s*mdcomposer:(embed|include|toc|nav|index):(start|end)(?:\s+[^>]*?)?\s*-->$/.exec(value);

export interface CompositionDirective {
  kind: 'include' | 'embed';
  start: number;
  end: number;
  target: string;
  standalone: boolean;
  argumentStart: number;
}
export const readCompositionDirective = (contents: string, node: AstNode): CompositionDirective | undefined => {
  if (node.type !== 'html' || !node.position) return;
  const match = /^<!--\s*@(include|embed)\(([^)]+)\)\s*-->$/.exec(node.value?.trim() ?? '');
  if (!match) return;
  const start = node.position.start.offset!;
  const end = node.position.end.offset!;
  const lineStart = contents.lastIndexOf('\n', start - 1) + 1;
  const lineEnd = contents.indexOf('\n', end);
  const standalone = !contents.slice(lineStart, start).trim() && !contents.slice(end, lineEnd < 0 ? contents.length : lineEnd).trim();
  const argumentStart = start + contents.slice(start, end).indexOf('@' + match[1] + '(') + match[1].length + 2 + match[2].length - match[2].trimStart().length;
  return { argumentStart, kind: match[1] === 'include' ? 'include' : 'embed', start, end, target: match[2].trim(), standalone };
};
