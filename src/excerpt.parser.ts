import { authorControl } from './control.parser.js';
import { headings, parseMarkdown, visit } from './markdown.parser.js';

type Range = { start: number; end: number };

export class ExcerptError extends Error {
  constructor(readonly path: string, readonly line: number, message: string) { super(message); }
}

// Parse the original source first so diagnostics retain authored line numbers.
export const readExcerpts = (contents: string, file: string, generated: Range[]) => {
  const excerpts = new Map<string, Range>();
  const boundaries: Range[] = [];
  let open: { name: string; start: number; line: number } | undefined;
  for (const node of parseMarkdown(contents).children ?? []) {
    if (node.type !== 'html' || !node.position) continue;
    const control = authorControl(node);
    if (control?.kind !== 'excerpt' && control?.kind !== 'endexcerpt' && control?.kind !== 'invalid-excerpt') continue;
    const { line, offset } = node.position.start;
    if (generated.some(region => region.start <= offset! && offset! < region.end)) continue;
    const start = contents.lastIndexOf('\n', offset! - 1) + 1;
    const newline = contents.indexOf('\n', node.position.end.offset!);
    const end = newline < 0 ? contents.length : newline;
    if (control.kind === 'excerpt') {
      const { name } = control;
      if (open) throw new ExcerptError(file, line, 'Nested excerpts are not allowed. Close ' + open.name + ' first.');
      if (excerpts.has(name)) throw new ExcerptError(file, line, 'Duplicate excerpt: ' + name);
      open = { name, start: end, line };
    } else if (control.kind === 'endexcerpt') {
      if (!open) throw new ExcerptError(file, line, 'Unexpected @endexcerpt without @excerpt.');
      excerpts.set(open.name, { start: open.start, end: start });
      open = undefined;
    } else throw new ExcerptError(file, line, 'Malformed excerpt boundary. Use @excerpt(name) or @endexcerpt on its own line.');
    boundaries.push({ start, end });
  }
  if (open) throw new ExcerptError(file, open.line, 'Missing @endexcerpt for ' + open.name);
  return { excerpts, boundaries };
};

export const trimBlankLines = (text: string): string => text.replace(/^(?:[ \t]*\n)+/, '').replace(/\n[ \t\n]*$/, '');

// Select against the complete AST. A reference may be defined after the selected
// passage, and copying unrelated definitions can expose omitted destinations.
export const selectPassage = (contents: string, file: string, section: string, named?: Range): string => {
  const tree = parseMarkdown(contents);
  let range = named;
  if (!range) {
    const entries = headings(contents, tree);
    const index = entries.findIndex(entry => entry.slug === section);
    if (index < 0) throw new Error('Missing heading fragment: ' + file + '#' + section);
    const next = entries.slice(index + 1).find(entry => entry.depth <= entries[index].depth);
    range = { start: entries[index].start, end: next?.start ?? contents.length };
  }
  const { start, end } = range;
  const needed = new Set<string>();
  const definitions: { id: string; raw: string }[] = [];
  visit(tree, node => {
    if (!node.position) return;
    const offset = node.position.start.offset!;
    const selected = offset >= start && offset < end;
    if (selected && (node.type === 'linkReference' || node.type === 'imageReference')) needed.add(node.identifier!);
    if (!selected && node.type === 'definition') definitions.push({ id: node.identifier!, raw: contents.slice(offset, node.position.end.offset!) });
  });
  const extra = definitions.filter(entry => needed.has(entry.id)).map(entry => entry.raw);
  return trimBlankLines(contents.slice(start, end)) + (extra.length ? '\n\n' + extra.join('\n') : '');
};
