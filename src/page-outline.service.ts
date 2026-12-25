import { authorControl } from './control.parser.js';
import type { ComposerConfig, PageOutline } from './composer.types.js';
import { extractMarkdownLinks, frontmatterLength, headingMap, parseMarkdown, parseMetadata } from './markdown.parser.js';

interface Region { kind: string; start: number; end: number }

// Only an opening H1 is a page title. Stop at the first body node, including
// import directives, so generated navigation cannot land inside their content.
export const pageHeader = (contents: string, regions: Region[] = [], tree = parseMarkdown(contents)) => {
  let end = frontmatterLength(contents) || (contents.startsWith('\uFEFF') ? 1 : 0);
  let title: number | undefined;
  for (const node of tree.children ?? []) {
    if (!node.position) continue;
    const start = node.position.start.offset!;
    if (start < end) continue;
    const nav = regions.find(region => region.kind === 'nav' && region.start === start);
    const control = authorControl(node);
    if (nav) end = nav.end;
    else if (node.type === 'heading' && node.depth === 1 && title === undefined) {
      title = start;
      end = node.position.end.offset!;
    } else if (control?.kind === 'metadata' || control?.kind === 'public') {
      end = node.position.end.offset!;
    } else break;
  }
  return { end, title };
};

const settings = (value: unknown): PageOutline => {
  if (typeof value !== 'object' || !value || Array.isArray(value)) throw new Error('toc must be a boolean or a settings object.');
  const options = value as PageOutline;
  if (Object.keys(options).some(key => !['minDepth','maxDepth','minHeadings','exclude'].includes(key))) throw new Error('Unknown toc setting.');
  for (const depth of [options.minDepth, options.maxDepth]) {
    if (depth !== undefined && (!Number.isInteger(depth) || depth < 1 || depth > 6)) throw new Error('toc heading depths must be integers from 1 to 6.');
  }
  if (options.minHeadings !== undefined && (!Number.isSafeInteger(options.minHeadings) || options.minHeadings < 1)) throw new Error('toc.minHeadings must be a positive integer.');
  if (options.exclude !== undefined && (!Array.isArray(options.exclude) || options.exclude.some(slug => typeof slug !== 'string'))) throw new Error('toc.exclude must be an array of heading IDs.');
  return options;
};

export const outlineSettings = (value: ComposerConfig['toc']) => value === true ? {} : value === false || value === undefined ? undefined : settings(value);

const manualLabels = /^(?:table of contents|contents|toc|on this page)$/i;
export const refreshOutline = (contents: string, regions: Region[], project: PageOutline | undefined, ending: string): string => {
  const existing = regions.filter(region => region.kind === 'toc');
  if (existing.length > 1) throw new Error('A page may have only one generated TOC.');
  const current = existing[0];
  const without = current ? contents.slice(0, current.start) + contents.slice(current.end) : contents;
  if (!project) return without;
  // Do not let old generated text contribute headings or page settings.
  // Blank in place to keep source offsets aligned with the other regions.
  const input = current ? contents.slice(0, current.start) + contents.slice(current.start, current.end).replace(/[^\r\n]/g, ' ') + contents.slice(current.end) : contents;
  const tree = parseMarkdown(input);
  const page = parseMetadata(input, tree).data.toc;
  if (page === false) return without;
  const options = page === true || page === undefined ? project : {...project, ...settings(page)};
  const {minDepth = 2, maxDepth = 6, minHeadings = 1, exclude = []} = options;
  if (minDepth > maxDepth) throw new Error('toc.minDepth exceeds maxDepth.');
  const {end: headerEnd, title} = pageHeader(input, regions, tree);
  // Earlier versions placed Home/Up after the first heading of any depth.
  // Keep that existing placement without attaching a marker to authored text.
  const end = Math.max(headerEnd, regions.find(region => region.kind === 'nav')?.end ?? 0);
  const inside = (start: number, all = false) => regions.some(region =>
    (all || region.kind === 'nav' || region.kind === 'toc') && region.start <= start && start < region.end);
  const entries = headingMap(input, tree);
  if (entries.some(entry => entry.start !== title && !inside(entry.start, true) && manualLabels.test(entry.text.trim()))) return without;
  const first = tree.children?.find(node => node.position && node.position.start.offset! >= end && !inside(node.position.start.offset!));
  if (first?.type === 'list') {
    const links = extractMarkdownLinks(input, tree).filter(link =>
      link.start >= first.position!.start.offset! && link.end <= first.position!.end.offset!);
    if (links.length && links.every(link => link.destination.startsWith('#'))) return without;
  }

  const lines: string[] = [];
  const levels: number[] = [];
  for (const {text, slug, depth, start} of entries) {
    if (!slug || start === title || inside(start) || depth < minDepth || depth > maxDepth || exclude.includes(slug)) continue;
    while (levels.length && levels.at(-1)! >= depth) levels.pop();
    const label = text.replace(/\s+/g, ' ').replace(/[!-/:-@\[-`{-~]/g, '\\$&');
    lines.push('  '.repeat(levels.length) + '- [' + label + '](#' + encodeURIComponent(slug) + ')');
    levels.push(depth);
  }
  if (lines.length < minHeadings) return without;
  const block = ['<!-- mdcomposer:toc:start -->', ...lines, '<!-- mdcomposer:toc:end -->'].join(ending);
  if (current) return contents.slice(0, current.start) + block + contents.slice(current.end);
  return contents.slice(0, end) + ending + ending + block + contents.slice(end);
};
