import type { SourceTrace } from './source-trace.util.js';
import { authorControl, generatedMarker, readCompositionDirective } from './control.parser.js';
import path from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { parse, postprocess, preprocess } from 'micromark';
import GithubSlugger from 'github-slugger';
import { parseDocument } from 'yaml';
import type { Diagnostic, MarkdownLink, MetadataResult } from './composer.types.js';
import { posix } from './filesystem.util.js';

export interface AstNode {
  type: string;
  value?: string;
  url?: string;
  identifier?: string;
  depth?: number;
  children?: AstNode[];
  position?: { start: { offset?: number; line: number; column: number }; end: { offset?: number; line: number; column: number } };
}
export const frontmatterLength = (contents: string): number =>
  /^(?:\uFEFF)?---\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(contents)?.[0].length ?? 0;

// YAML's closing --- would otherwise turn metadata into a setext heading.
// Keep offsets and lines identical in the AST and concrete destination tokens.
const markdownBody = (contents: string): string => {
  const length = frontmatterLength(contents);
  return length ? contents.slice(0, length).replace(/[^\r\n\uFEFF]/g, ' ') + contents.slice(length) : contents;
};
export const parseMarkdown = (contents: string): AstNode => {
  const tree = fromMarkdown(markdownBody(contents)) as unknown as AstNode;
  if (contents.startsWith('\uFEFF')) visit(tree, node => {
    if (node.position?.start.offset !== undefined) node.position.start.offset += 1;
    if (node.position?.end.offset !== undefined) node.position.end.offset += 1;
  });
  return tree;
};
export const visit = (node: AstNode, callback: (node: AstNode) => void): void => {
  callback(node);
  for (const child of node.children ?? []) visit(child, callback);
};
export const nodeText = (node: AstNode): string => node.value ?? (node.children ?? []).map(nodeText).join('');

export const headingMap = (contents: string, tree?: AstNode) => {
  const slugger = new GithubSlugger();
  const result: { text: string; slug: string; depth: number; start: number; end: number }[] = [];
  visit(tree ?? parseMarkdown(contents), node => {
    if (node.type !== 'heading' || !node.position) return;
    const text = nodeText(node);
    result.push({ text, slug: slugger.slug(text), depth: node.depth!, start: node.position.start.offset!, end: node.position.end.offset! });
  });
  return result;
};
export const headings = (contents: string, tree?: AstNode) => headingMap(contents, tree).map(({ text, ...heading }) => heading);
export const headingSlugs = (contents: string, tree?: AstNode): Set<string> => new Set(headings(contents, tree).map(heading => heading.slug));

// Generated payloads cannot supply the enclosing page's publication authority.
export const authoredBlocks = (tree: AstNode): AstNode[] => {
  let depth = 0;
  return (tree.children ?? []).filter(node => {
    const marker = node.type === 'html' && generatedMarker(node.value?.trim() ?? '');
    if (!marker) return depth === 0;
    depth = marker[2] === 'start' ? depth + 1 : Math.max(0, depth - 1);
    return false;
  });
};

const legacyStatusLines = (contents: string, nodes: AstNode[]): string[] => {
  const raw = (node: AstNode) => contents.slice(node.position!.start.offset!, node.position!.end.offset!);
  const status = nodes.findIndex(node => node.type === 'heading' && node.depth === 2 && /^##[ \t]+Status[ \t]*$/i.test(raw(node)));
  if (status < 0) return [];
  const lines: string[] = [];
  for (const node of nodes.slice(status + 1)) {
    if (node.type === 'thematicBreak' || (node.type === 'heading' && node.depth! <= 2)) break;
    const paragraphs = node.type === 'list'
      ? (node.children ?? []).filter(item => raw(item).startsWith('-')).map(item => item.children?.[0])
      : [node];
    for (const paragraph of paragraphs) {
      if (paragraph?.type !== 'paragraph') continue;
      // Keep the authored scalar, including Markdown punctuation, but require
      // the key itself to begin in visible text, never code or a comment.
      const visible = new Set<number>();
      for (const child of paragraph.children ?? []) {
        if (child.type !== 'text' || !child.position) continue;
        for (let line = child.position.start.line; line <= child.position.end.line; line++) visible.add(line);
      }
      raw(paragraph).split(/\r?\n/).forEach((line, index) => {
        if (visible.has(paragraph.position!.start.line + index)) lines.push(line);
      });
    }
  }
  return lines;
};

export const parseMetadata = (contents: string, tree?: AstNode): MetadataResult => {
  const normalized = contents.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const issues: string[] = [];
  const data: Record<string, unknown> = {};
  const blocks: string[] = [];
  if (normalized.startsWith('---\n')) {
    const delimiter = /^---[ \t]*(?=\n|$)/gm;
    delimiter.lastIndex = 4;
    const end = delimiter.exec(normalized);
    if (!end) issues.push('Frontmatter metadata block is incomplete.');
    else blocks.push(normalized.slice(4, end.index));
  }
  const marker = '<!-- mdcomposer:meta';
  const nodes = authoredBlocks(tree ?? parseMarkdown(contents));
  const comments = nodes.filter(node => {
    const kind = authorControl(node)?.kind;
    return kind === 'metadata' || kind === 'incomplete-metadata';
  });
  if (comments.length) {
    const comment = comments[0].value!;
    const start = comment.indexOf(marker);
    const body = comment.indexOf('\n', start);
    const end = comment.indexOf('-->', start);
    if (body < 0 || end < body) issues.push('Comment metadata block is incomplete.');
    else blocks.push(comment.slice(body + 1, end));
    if (comments.length > 1) issues.push('Multiple mdcomposer metadata blocks are not allowed.');
  }
  if (!blocks.length) {
    const lines = legacyStatusLines(contents, nodes);
    if (lines.length) {
      const fields = lines.flatMap(line => {
        const match = /^\s*-?\s*([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/.exec(line);
        if (!match) return [];
        const inlineCode = /^(`+)([\s\S]*?)\1$/.exec(match[2]);
        const value = inlineCode ? inlineCode[2] : match[2];
        return [`${JSON.stringify(match[1])}: ${JSON.stringify(value)}`];
      });
      if (fields.length) blocks.push(fields.join('\n'));
    }
  }
  for (const block of blocks) {
    try {
      const document = parseDocument(block, { uniqueKeys: true });
      issues.push(...document.errors.map(error => error.message));
      const parsed: unknown = document.toJS({ maxAliasCount: 100 });
      if (parsed === null && !block.trim()) continue;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { issues.push('Metadata must be a mapping.'); continue; }
      for (const [key, value] of Object.entries(parsed)) {
        if (Object.prototype.hasOwnProperty.call(data, key)) issues.push(`Metadata key is defined in both comment and frontmatter: ${key}`);
        Object.defineProperty(data, key, { value, enumerable: true, configurable: true });
      }
    } catch (error) { issues.push((error as Error).message); }
  }
  if (data.audience !== undefined && typeof data.audience !== 'string') issues.push('Expected an audience string.');
  return { data, hasMetadata: blocks.length > 0, issues };
};

export const validateMetadata = (contents: string, requiredFields: string[] = [], parsed = parseMetadata(contents)): Diagnostic[] => {
  const diagnostics: Diagnostic[] = parsed.issues.map(message => ({ ruleId: 'metadata', severity: 'error', message }));
  for (const field of requiredFields) {
    const value = field.split('.').reduce<unknown>((current, key) => current && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined, parsed.data);
    if (value === undefined || value === null || value === '') diagnostics.push({ ruleId: 'metadata', severity: 'error', message: `Missing required metadata: ${field}` });
  }
  return diagnostics;
};

const referenceId = (identifier: string): string => identifier.toLowerCase().replace(/\s+/g, ' ');
export const extractMarkdownLinks = (contents: string, tree = parseMarkdown(contents)): MarkdownLink[] => {
  const definitions = new Map<string, string>();
  visit(tree, node => {
    if (node.type !== 'definition') return;
    const id = referenceId(node.identifier!);
    // A later definition cannot change the first destination used by Markdown.
    if (!definitions.has(id)) definitions.set(id, node.url!);
  });
  const result: MarkdownLink[] = [];
  visit(tree, node => {
    if (!node.position) return;
    const position = { line: node.position.start.line, column: node.position.start.column, start: node.position.start.offset!, end: node.position.end.offset! };
    if (node.type === 'link' || node.type === 'image' || node.type === 'definition') result.push({ destination: node.url!, kind: node.type as MarkdownLink['kind'], ...position });
    if (node.type === 'linkReference' || node.type === 'imageReference') {
      const id = referenceId(node.identifier!);
      const destination = definitions.get(id);
      result.push({ destination: destination ?? '', kind: 'reference', referenceKind: node.type === 'imageReference' ? 'image' : 'link', ...position, ...(destination === undefined ? { unresolvedReference: id } : {}) });
    }
    if (node.type === 'text') {
      const raw = contents.slice(position.start, position.end);
      for (const match of raw.matchAll(/!?\[([^\]\n]+)\]\[([^\]\n]*)\]/g)) {
        const before = raw.slice(0, match.index);
        const slashes = /\\*$/.exec(before)?.[0].length ?? 0;
        if (slashes % 2) continue;
        const id = referenceId(match[2] || match[1]);
        if (definitions.has(id)) continue;
        const start = position.start + match.index!;
        const preceding = contents.slice(0, start).split('\n');
        result.push({ destination: '', kind: 'reference', referenceKind: match[0].startsWith('!') ? 'image' : 'link', line: preceding.length, column: preceding.at(-1)!.length + 1, start, end: start + match[0].length, unresolvedReference: id });
      }
    }
  });
  return result;
};

export const externalLink = (url: string): boolean => /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url);
export const splitLink = (url: string): { pathname: string; fragment: string; query: string } => {
  const hash = url.indexOf('#');
  const withoutHash = hash >= 0 ? url.slice(0, hash) : url;
  const queryIndex = withoutHash.indexOf('?');
  return { pathname: queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash, query: queryIndex >= 0 ? withoutHash.slice(queryIndex) : '', fragment: hash >= 0 ? url.slice(hash + 1) : '' };
};
export const decodePath = (value: string): string => { try { return decodeURIComponent(value); } catch { return value; } };

// Paths are filesystem names. Query and fragment text already came through
// Markdown decoding and must survive a second parse without entity expansion.
const escapeByte = (char: string) => '%' + char.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase();
export const encodeRelativePath = (relative: string) => encodeURI(relative).replace(/[()?#&]/g, escapeByte);
export const markdownSuffix = (suffix: string) =>
  suffix.replace(/[()<>\\]/g, escapeByte).replace(/\s/g, encodeURIComponent).replace(/&/g, '&amp;');

export const destinationRanges = (contents: string): { start: number; end: number }[] => {
  const events = postprocess(parse().document().write(preprocess()(markdownBody(contents), undefined, true)));
  const offset = contents.startsWith('\uFEFF') ? 1 : 0;
  return events.flatMap(([event, token]) => event === 'enter' && ['resourceDestinationString', 'definitionDestinationString'].includes(token.type) && token.start.offset !== undefined && token.end.offset !== undefined ? [{ start: token.start.offset + offset, end: token.end.offset + offset }] : []);
};

export const rebaseMarkdownReferences = (contents: string, sourceFile: string, destinationFile: string, root: string | undefined, targets: Record<string, string> | undefined, mapDirectiveTargets: boolean, trace?: SourceTrace): string => {
  const changes: { start: number; end: number; value: string }[] = [];
  const tree = parseMarkdown(contents);
  const ranges = destinationRanges(contents);
  const rebaseDestination = (destination: string, mapping: Record<string, string> | undefined, directive = false): string => {
    const parts = splitLink(destination);
    const pathname = decodePath(parts.pathname);
    const originalTarget = parts.pathname.startsWith('/') && root ? path.resolve(root, `.${pathname}`) : parts.pathname ? path.resolve(path.dirname(sourceFile), pathname) : sourceFile;
    const target = mapping?.[originalTarget] ?? originalTarget;
    let relative = posix(path.relative(path.dirname(destinationFile), target));
    if (!relative.startsWith('.')) relative = `./${relative}`;
    if (pathname.endsWith('/') && !relative.endsWith('/')) relative += '/';
    const suffix = destination.slice(parts.pathname.length);
    return encodeRelativePath(relative) + (directive ? suffix : markdownSuffix(suffix));
  };
  for (const link of extractMarkdownLinks(contents, tree)) {
    if (!link.destination || link.kind === 'reference' || externalLink(link.destination)) continue;
    const range = ranges.filter(candidate => candidate.start >= link.start && candidate.end <= link.end).at(-1);
    if (!range) continue;
    changes.push({ start: range.start, end: range.end, value: trace ? trace.at(link.start, () => rebaseDestination(link.destination, targets)) : rebaseDestination(link.destination, targets) });
  }
  visit(tree, node => {
    const directive = readCompositionDirective(contents, node);
    if (!directive?.standalone) return;
    const { target: destination, argumentStart: start } = directive;
    if (!destination || externalLink(destination)) return;
    const rebase = () => rebaseDestination(destination, mapDirectiveTargets ? targets : undefined, true);
    changes.push({ start, end: start + destination.length, value: trace ? trace.at(directive.start, rebase) : rebase() });
  });
  let output = contents;
  trace?.edit(changes.map(({ start, end, value }) => ({ start, end, length: value.length })));
  for (const change of changes.sort((a, b) => b.start - a.start)) output = output.slice(0, change.start) + change.value + output.slice(change.end);
  return output;
};

export const rebaseMarkdownLinks = (contents: string, sourceFile: string, destinationFile: string, root?: string, targets?: Record<string, string>): string => rebaseMarkdownReferences(contents, sourceFile, destinationFile, root, targets, true);
