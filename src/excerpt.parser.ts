import { LocatedError, type SourceTrace } from './source-trace.util.js';
import { authorControl } from './control.parser.js';
import { headings, parseMarkdown, visit } from './markdown.parser.js';

type Range = { start: number; end: number };

// Parse the original source first so diagnostics retain authored line numbers.
export const readExcerpts = (contents: string, file: string, generated: Range[]) => {
  const excerpts = new Map<string, Range>();
  const boundaries: Range[] = [];
  let open: { name: string; start: number; line: number; column: number } | undefined;
  for (const node of parseMarkdown(contents).children ?? []) {
    if (node.type !== 'html' || !node.position) continue;
    const control = authorControl(node);
    if (control?.kind !== 'excerpt' && control?.kind !== 'endexcerpt' && control?.kind !== 'invalid-excerpt') continue;
    const { line, column, offset } = node.position.start;
    if (generated.some(region => region.start <= offset! && offset! < region.end)) continue;
    const start = contents.lastIndexOf('\n', offset! - 1) + 1;
    const newline = contents.indexOf('\n', node.position.end.offset!);
    const end = newline < 0 ? contents.length : newline;
    if (control.kind === 'excerpt') {
      const { name } = control;
      if (open) throw new LocatedError({ path: file, line, column }, 'Nested excerpts are not allowed. Close ' + open.name + ' first.');
      if (excerpts.has(name)) throw new LocatedError({ path: file, line, column }, 'Duplicate excerpt: ' + name);
      open = { name, start: end, line, column };
    } else if (control.kind === 'endexcerpt') {
      if (!open) throw new LocatedError({ path: file, line, column }, 'Unexpected @endexcerpt without @excerpt.');
      excerpts.set(open.name, { start: open.start, end: start });
      open = undefined;
    } else throw new LocatedError({ path: file, line, column }, 'Malformed excerpt boundary. Use @excerpt(name) or @endexcerpt on its own line.');
    boundaries.push({ start, end });
  }
  if (open) throw new LocatedError({ path: file, line: open.line, column: open.column }, 'Missing @endexcerpt for ' + open.name);
  return { excerpts, boundaries };
};

export const trimBlankLines = (text: string, trace?: SourceTrace): string => {
  const trimmed = text.replace(/^(?:[ \t]*\n)+/, '').replace(/\n[ \t\n]*$/, '');
  trace?.remove([{ start: 0, end: text.indexOf(trimmed) }]);
  return trimmed;
};

// Select against the complete AST. A reference may be defined after the selected
// passage, and copying unrelated definitions can expose omitted destinations.
export const selectPassage = (contents: string, file: string, section: string, named?: Range, trace?: SourceTrace): string => {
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
  const definitions: { id: string; offset: number; raw: string }[] = [];
  visit(tree, node => {
    if (!node.position) return;
    const offset = node.position.start.offset!;
    const selected = offset >= start && offset < end;
    if (selected && (node.type === 'linkReference' || node.type === 'imageReference')) needed.add(node.identifier!);
    if (!selected && node.type === 'definition') definitions.push({ id: node.identifier!, offset, raw: contents.slice(offset, node.position.end.offset!) });
  });
  const extra = definitions.filter(entry => needed.has(entry.id));
  const body = trimBlankLines(contents.slice(start, end));
  const first = contents.indexOf(body, start);
  if (trace) {
    const previous = trace.locate;
    trace.locate = offset => {
      if (offset < body.length) return previous(first + offset);
      offset -= body.length + 2;
      for (const definition of extra) {
        if (offset < definition.raw.length) return previous(definition.offset + offset);
        offset -= definition.raw.length + 1;
      }
    };
  }
  return body + (extra.length ? '\n\n' + extra.map(entry => entry.raw).join('\n') : '');
};
