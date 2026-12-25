import { authorControl, generatedMarker, readCompositionDirective, type CompositionDirective } from './control.parser.js';
import { outlineSettings, pageHeader, refreshOutline } from './page-outline.service.js';
import { LocatedError, SourceResolutionError, SourceTrace } from './source-trace.util.js';
import { readExcerpts, selectPassage, trimBlankLines } from './excerpt.parser.js';
import fs from 'node:fs';
import path from 'node:path';
import { stringify } from 'yaml';
import type { ComposeOptions, ComposePlan, ComposerConfig, ComposerOptions, Diagnostic, ImportRegionInspection, LintResult } from './composer.types.js';
import { globMatch, inside, markdownFiles, posix, safePath, safeRoot, sha256 } from './filesystem.util.js';
import { authoredBlocks, decodePath, externalLink, extractMarkdownLinks, headingSlugs, nodeText, parseMarkdown, parseMetadata, rebaseMarkdownReferences, splitLink, validateMetadata, visit } from './markdown.parser.js';
import type { AstNode } from './markdown.parser.js';
import type { MetadataResult } from './composer.types.js';
import { offlineSources, sourceCache } from './sources.service.js';

const message = (ruleId: string, file: string, error: unknown): Diagnostic => ({ ruleId, severity: 'error', path: file, ...(error instanceof LocatedError ? { ruleId: error.ruleId, ...error.location } : {}), message: error instanceof Error ? error.message : String(error) });
const audienceOf = (contents: string, config: ComposerConfig): string => String(parseMetadata(contents).data.audience ?? config.defaultAudience ?? 'internal');
const hasPublicMarker = (contents: string): boolean => {
  return authoredBlocks(parseMarkdown(contents)).some(node => authorControl(node)?.kind === 'public');
};
const titleOf = (contents: string, filename: string): string => {
  const node = parseMarkdown(contents).children?.find(child => child.type === 'heading');
  return node ? nodeText(node) : path.basename(filename, '.md').replace(/[-_]/g, ' ');
};
const normalize = (contents: string): string => contents.replace(/\r\n/g, '\n');
const lineEnding = (contents: string, offset = 0): string => /\r\n|\n/.exec(contents.slice(offset))?.[0] ?? /\r\n|\n/.exec(contents)?.[0] ?? '\n';
const generatedLines = (contents: string, ending: string): string => normalize(contents).replace(/\n/g, ending);

interface Region<Kind extends string = string> { start: number; end: number; kind: Kind }
const managedRegions = <Kind extends string>(contents: string, kinds: readonly Kind[], tree = parseMarkdown(contents)): Region<Kind>[] => {
  const result: Region<Kind>[] = [];
  let open: { start: number; kind: Kind } | undefined;
  visit(tree, node => {
    if (node.type !== 'html' || !node.position) return;
    const value = node.value?.trim() ?? '';
    const candidate = /^<!--\s*mdcomposer:([a-z]+)(?=[:\s]|-->)/.exec(value);
    const kind = candidate && kinds.find(kind => kind === candidate[1]);
    if (!kind) return;
    const start = node.position.start.offset!;
    const commentClose = contents.indexOf('-->', start);
    const end = commentClose < 0 ? node.position.end.offset! : commentClose + 3;
    const lineStart = contents.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = contents.indexOf('\n', end);
    if (contents.slice(lineStart, start).trim() || contents.slice(end, lineEnd < 0 ? contents.length : lineEnd).trim()) return;
    const match = generatedMarker(value);
    if (!match) throw new Error(`Malformed generated marker: ${kind}`);
    if (match[2] === 'start') {
      if (open) throw new Error(`Nested or mismatched generated markers: ${kind}`);
      open = { start, kind };
    } else {
      if (!open || open.kind !== kind) throw new Error(`Generated end marker has no matching start: ${kind}`);
      result.push({ start: open.start, end: node.position.end.offset!, kind: open.kind });
      open = undefined;
    }
  });
  if (open) throw new Error(`Generated start marker has no matching end: ${open.kind}`);
  return result;
};

// Only whitespace may separate a region from its directive. Index the
// next non-whitespace offset once, even on pages with many imports.
const importOwners = (contents: string, tree: AstNode) => {
  const owners = new Map<number, CompositionDirective>();
  visit(tree, node => {
    const directive = readCompositionDirective(contents, node);
    if (!directive?.standalone) return;
    let next = directive.end;
    while (next < contents.length && /\s/.test(contents[next])) next++;
    owners.set(next, directive);
  });
  return (region: Region) => {
    const directive = owners.get(region.start);
    return directive?.kind === region.kind ? directive : undefined;
  };
};

export const inspectImportRegions = (contents: string): ImportRegionInspection => {
  try {
    if (typeof contents !== 'string') throw new Error('Expected Markdown text.');
    const tree = parseMarkdown(contents);
    const owner = importOwners(contents, tree);
    const regions = managedRegions(contents, ['include', 'embed'] as const, tree).map(region => {
      const preceding = owner(region);
      const directive = preceding ? { start: preceding.start, end: preceding.end, target: preceding.target } : undefined;
      return { ...region, sha256: sha256(contents.slice(region.start, region.end)), ...(directive ? { directive } : {}) };
    });
    return { regions, diagnostics: [] };
  } catch (error) { return { regions: [], diagnostics: [message('managed-regions', '', error)] }; }
};

const stripImportPayloads = (contents: string, trace?: SourceTrace): string => {
  const removed = [];
  let output = contents;
  for (const region of managedRegions(contents, ['include', 'embed']).sort((a, b) => b.start - a.start)) {
    const precedingEnd = contents.slice(0, region.start);
    const newlineLength = precedingEnd.endsWith('\r\n') ? 2 : precedingEnd.endsWith('\n') ? 1 : 0;
    const start = region.start - newlineLength;
    removed.push({ start, end: region.end });
    output = output.slice(0, start) + output.slice(region.end);
  }
  trace?.remove(removed);
  return output;
};

const stripMachineContent = (contents: string, trace?: SourceTrace): string => {
  const removed = [];
  const ranges: Region[] = managedRegions(contents, ['nav', 'index', 'toc']);
  for (const node of authoredBlocks(parseMarkdown(contents))) {
    if (node.position && authorControl(node)?.kind === 'metadata') ranges.push({ start: node.position.start.offset!, end: node.position.end.offset!, kind: 'metadata' });
  }
  const frontmatter = /^(?:\uFEFF)?---\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(contents);
  if (frontmatter) ranges.push({ start: 0, end: frontmatter[0].length, kind: 'frontmatter' });
  let output = contents;
  for (const region of ranges.sort((a, b) => b.start - a.start)) {
    // Undo the two generated separators when stripping a page's navigation.
    const start = (region.kind === 'nav' || region.kind === 'toc') && contents.slice(region.start - 2, region.start) === '\n\n' ? region.start - 2 : region.start;
    removed.push({ start, end: region.end });
    output = output.slice(0, start) + output.slice(region.end);
  }
  trace?.remove(removed);
  return trimBlankLines(output, trace);
};

const relativeTarget = (root: string, source: string, destination: string, validatePath = true): { file: string; fragment: string } => {
  const parts = splitLink(destination);
  if (externalLink(destination)) throw new Error(`External imports are not allowed: ${destination}`);
  const pathname = decodePath(parts.pathname);
  const absolute = pathname.startsWith('/') ? path.resolve(root, `.${pathname}`) : pathname ? path.resolve(root, path.dirname(source), pathname) : path.resolve(root, source);
  if (!inside(root, absolute)) throw new Error(`Reference leaves repository root: ${destination}`);
  const file = posix(path.relative(root, absolute)) || '.';
  if (validatePath) safePath(root, file);
  return { file, fragment: decodePath(parts.fragment) };
};

const readVirtual = (root: string, documents: Map<string, string>, file: string): string | undefined => {
  if (documents.has(file)) return documents.get(file);
  const absolute = safePath(root, file);
  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) return;
  return fs.readFileSync(absolute, 'utf8');
};

const lintVirtual = (root: string, documents: Map<string, string>, files: string[], config: ComposerConfig, readSource?: (file: string) => string, traces?: Map<string, SourceTrace>): LintResult => {
  const diagnostics: Diagnostic[] = [];
  const analyses = new Map<string, { contents: string; tree: AstNode; metadata: MetadataResult; slugs?: Set<string> }>();
  const contentCache = new Map(documents);
  const pathCache = new Map<string, string>();
  const targetCache = new Map<string, { file: string; directoryOnly: boolean }>();
  const checkedPath = (file: string): string => {
    if (!pathCache.has(file)) pathCache.set(file, safePath(root, file));
    return pathCache.get(file)!;
  };
  const readDocument = (file: string): string => {
    if (!contentCache.has(file)) contentCache.set(file, (readSource ? readSource(file) : readVirtual(root, documents, file))!);
    return contentCache.get(file)!;
  };
  const analyze = (file: string, contents: string) => {
    const cached = analyses.get(file);
    if (cached?.contents === contents) return cached;
    const tree = parseMarkdown(contents);
    const result = { contents, tree, metadata: parseMetadata(contents, tree), slugs: undefined as Set<string> | undefined };
    analyses.set(file, result);
    return result;
  };
  const documentAudience = (analysis: ReturnType<typeof analyze>): string => String(analysis.metadata.data.audience ?? config.defaultAudience ?? 'internal');
  const resolveTarget = (file: string): { file: string; directoryOnly: boolean } => {
    if (targetCache.has(file)) return targetCache.get(file)!;
    let targetFile = file;
    let absolute = checkedPath(targetFile);
    if (fs.existsSync(absolute) && fs.statSync(absolute).isDirectory()) {
      const document = ['index.md', 'README.md'].map(name => posix(path.normalize(`${targetFile}/${name}`)).replace(/^\.\//, '')).find(candidate => {
        const resolved = checkedPath(candidate);
        return documents.has(candidate) || (fs.existsSync(resolved) && fs.statSync(resolved).isFile());
      });
      if (!document) {
        const result = { file, directoryOnly: true }; targetCache.set(file, result); return result;
      }
      targetFile = document;
      absolute = checkedPath(targetFile);
    }
    if (!documents.has(targetFile) && !fs.existsSync(absolute) && !path.extname(targetFile)) {
      const markdown = `${targetFile}.md`;
      if (documents.has(markdown) || fs.existsSync(checkedPath(markdown))) targetFile = markdown;
      absolute = checkedPath(targetFile);
    }
    if (!documents.has(targetFile) && !fs.existsSync(absolute)) throw new Error(`Missing local target: ${file}`);
    const result = { file: targetFile, directoryOnly: false };
    targetCache.set(file, result);
    return result;
  };
  for (const file of files) {
    const contents = documents.get(file)!;
    const sourceAnalysis = analyze(file, contents);
    diagnostics.push(...validateMetadata(contents, config.requiredMetadata, sourceAnalysis.metadata).map(diagnostic => ({ ...diagnostic, path: file })));
    const definitions = new Map<string, string>();
    visit(sourceAnalysis.tree, node => {
      if (node.type !== 'definition') return;
      const id = node.identifier!.toLowerCase();
      if (definitions.has(id) && definitions.get(id) !== node.url) diagnostics.push({ ...message('duplicate-reference', file, `Reference '${id}' has conflicting destinations.`), ...traces?.get(file)?.locate(node.position!.start.offset!) });
      definitions.set(id, node.url!);
    });
    for (const link of extractMarkdownLinks(contents, sourceAnalysis.tree)) {
      if (link.unresolvedReference) { diagnostics.push({ ...message('links', file, `Reference has no definition: ${link.unresolvedReference}`), line: link.line, column: link.column, ...traces?.get(file)?.locate(link.start) }); continue; }
      if (!link.destination || externalLink(link.destination)) continue;
      try {
        const target = relativeTarget(root, file, link.destination, false);
        const resolved = resolveTarget(target.file);
        if (resolved.directoryOnly) {
          if (target.fragment) throw new Error(`Cannot validate heading fragment in a directory without index.md or README.md: ${link.destination}`);
          continue;
        }
        const targetFile = resolved.file;
        if (sourceCache(targetFile) && documentAudience(sourceAnalysis) === (config.publicAudience ?? 'public')) {
          throw new Error('Public links cannot target the source cache. Map this reference to a reviewed local file: ' + link.destination);
        }
        if (targetFile.toLowerCase().endsWith('.md')) {
          const targetContents = readDocument(targetFile);
          const targetAnalysis = analyze(targetFile, targetContents);
          if (target.fragment) targetAnalysis.slugs ??= headingSlugs(targetContents, targetAnalysis.tree);
          if (target.fragment && !targetAnalysis.slugs!.has(target.fragment)) throw new Error(`Missing heading fragment: ${link.destination}`);
          if (documentAudience(sourceAnalysis) === (config.publicAudience ?? 'public') && documentAudience(targetAnalysis) !== (config.publicAudience ?? 'public')) {
            throw new Error(`Public document references an internal document: ${link.destination}`);
          }
        }
      } catch (error) { diagnostics.push({ ...message('links', file, error), line: link.line, column: link.column, ...traces?.get(file)?.locate(link.start) }); }
    }
  }
  return { ok: !diagnostics.some(diagnostic => diagnostic.severity === 'error'), diagnostics };
};

export const lintDocuments = (options: ComposerOptions): LintResult => {
  try {
    const root = safeRoot(options.root);
    const files = markdownFiles(root, options.inputs, options.config);
    const documents = new Map(files.map(file => [file, fs.readFileSync(safePath(root, file), 'utf8')]));
    return lintVirtual(root, documents, files, options.config ?? {});
  } catch (error) { return { ok: false, diagnostics: [message('filesystem', '', error)] }; }
};

const metadataBlock = (data: Record<string, unknown>, format: 'comment' | 'frontmatter'): string => format === 'frontmatter' ? `---\n${stringify(data).trimEnd()}\n---` : `<!-- mdcomposer:meta\n${stringify(data).trimEnd()}\n-->`;
const addMetadata = (contents: string, file: string, config: ComposerConfig): string => {
  if (parseMetadata(contents).hasMetadata) return contents;
  const data: Record<string, unknown> = { title: titleOf(contents, file), audience: config.defaultAudience ?? 'internal', index: { include: path.basename(file) !== 'index.md' } };
  if (config.requiredMetadata?.includes('state')) data.state = 'draft';
  const ending = lineEnding(contents);
  const block = generatedLines(metadataBlock(data, config.metadataFormat ?? 'comment'), ending);
  const prefixOffset = contents.startsWith('\uFEFF') ? 1 : 0;
  if (config.metadataFormat === 'frontmatter') return `${contents.slice(0, prefixOffset)}${block}${ending}${ending}${contents.slice(prefixOffset)}`;
  const heading = parseMarkdown(contents).children?.find(node => node.type === 'heading');
  if (!heading?.position) return `${contents.slice(0, prefixOffset)}${block}${ending}${ending}${contents.slice(prefixOffset)}`;
  const offset = heading.position.end.offset!;
  return `${contents.slice(0, offset)}${ending}${ending}${block}${contents.slice(offset)}`;
};

const compositionTargets = (root: string, selected: Record<string, string> | undefined): Map<string, string> => {
  const targets = new Map<string, string>();
  if (selected === undefined) return targets;
  if (!selected || typeof selected !== 'object' || Array.isArray(selected)) throw new Error('Composition targetMap must be a relative path mapping.');
  const identities = new Set<string>();
  const checkedIdentity = (value: string): string => {
    if (typeof value !== 'string' || /[?#]/.test(value) || value.replace(/\\/g, '/').split('/').includes('..') || externalLink(value)) throw new Error(`Invalid composition targetMap identity: ${value}`);
    const absolute = safePath(root, value);
    if (!absolute.toLowerCase().endsWith('.md')) throw new Error(`Composition targetMap requires Markdown identities: ${value}`);
    if (fs.existsSync(absolute) && !fs.statSync(absolute).isFile()) throw new Error(`Composition targetMap identity is not a file: ${value}`);
    return posix(path.relative(root, absolute));
  };
  for (const [source, target] of Object.entries(selected)) {
    const sourceFile = checkedIdentity(source);
    const targetFile = checkedIdentity(target);
    const identity = sourceFile.toLowerCase();
    if (identities.has(identity)) throw new Error(`Duplicate composition targetMap identity: ${source}`);
    identities.add(identity);
    if (!fs.existsSync(safePath(root, sourceFile))) throw new Error(`Composition targetMap source does not exist: ${source}`);
    targets.set(sourceFile, targetFile);
  }
  return targets;
};

export const planCompose = (options: ComposeOptions): ComposePlan => planWithinRoot(options);

// Bundling narrows the filesystem root. Existing regions may have been composed
// from the project root, so compare the exact project spelling as well.
export const planWithinRoot = (options: ComposeOptions, publicationPrefix?: string): ComposePlan => {
  const plan: ComposePlan = { format: 1, root: path.resolve(options.root), sources: {}, changes: [], diagnostics: [], operations: options.operations ?? ['include', 'embed', 'index'] };
  const config = options.config ?? {};
  const publicProjection = config.audience !== 'all' && config.audience === (config.publicAudience ?? 'public');
  try {
    plan.root = safeRoot(options.root);
    const root = plan.root;
    const remote = offlineSources(plan, config.sources);
    const resolveImport = (file: string, destination: string) => {
      const source = remote.imported(file, destination);
      if (source) return source;
      const target = relativeTarget(root, file, destination);
      if (sourceCache(target.file)) throw new Error('Use repo:alias/path for pinned sources.');
      return target;
    };
    if (plan.operations.some(operation => !['include', 'embed', 'index', 'metadata'].includes(operation))) throw new Error('Unknown composition operation.');
    const targetMap = compositionTargets(root, options.targetMap);
    const absoluteTargets = Object.fromEntries([...targetMap].map(([source, target]) => [path.resolve(root, source), path.resolve(root, target)]));
    const originals = new Map<string, string>();
    const byteLengths = new Map<string, number>();
    const files = markdownFiles(root, options.inputs, config);
    const load = (file: string): string => {
      if (!originals.has(file)) {
        const absolute = safePath(root, file);
        if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) throw new Error(`Import does not exist: ${file}`);
        const bytes = fs.readFileSync(absolute);
        byteLengths.set(file, bytes.length);
        const digest = sha256(bytes);
        if (Object.hasOwn(plan.sources, file) && plan.sources[file] !== digest) throw new Error('Source changed while composing: ' + file);
        originals.set(file, bytes.toString('utf8'));
        plan.sources[file] = digest;
      }
      return originals.get(file)!;
    };
    for (const file of files) load(file);
    for (const [source, target] of targetMap) {
      load(source);
      if (fs.existsSync(safePath(root, target))) load(target);
    }
    const maxImports = config.maxImports === undefined ? 4096 : config.maxImports;
    const maxImportBytes = config.maxImportBytes === undefined ? 64 * 1024 * 1024 : config.maxImportBytes;
    for (const [name, value] of Object.entries({ maxImports, maxImportBytes })) {
      if (!Number.isSafeInteger(value) || value < 0) throw new Error(name + ' must be a nonnegative safe integer.');
    }
    let visits = 0;
    let inputBytes = 0;
    let exhausted = false;
    // Cache only immutable, context-independent input within this plan. Selection,
    // recursion checks, permissions and destination rebasing still run per edge.
    const cleanSources = new Map<string, { body: string; provenance: string; trace: SourceTrace }>();
    const cleanSource = (file: string) => {
      if (!cleanSources.has(file)) {
        const normalized = normalize(load(file));
        const trace = SourceTrace.authored(remote.provenance(file), normalized);
        const body = stripMachineContent(stripImportPayloads(normalized, trace), trace);
        cleanSources.set(file, { body, provenance: sha256(body), trace });
      }
      return cleanSources.get(file)!;
    };
    const audiences = new Map<string, string>();
    const sourceAudience = (file: string) => {
      if (!audiences.has(file)) audiences.set(file, audienceOf(load(file), config));
      return audiences.get(file)!;
    };
    const configuredRoots = config.roots?.length ? config.roots : ['.'];
    const ownerRoot = (file: string): string => configuredRoots.filter(candidate => inside(safePath(root, candidate), safePath(root, file))).sort((a, b) => b.length - a.length)[0] ?? '.';
    const expectedImports = new Map<string, string[]>();
    const traces = new Map<string, SourceTrace>();
    const expand = (file: string, stack: string[], wrap: boolean, section?: string): { contents: string; trace: SourceTrace } => {
      if (stack.includes(file)) throw new Error(`Import cycle: ${[...stack, file].join(' -> ')}`);
      if (stack.length >= (config.maxDepth ?? 32)) throw new Error(`Import depth exceeds ${config.maxDepth ?? 32}.`);
      const original = wrap ? load(file) : normalize(load(file));
      const identity = remote.provenance(file);
      const trace = wrap ? SourceTrace.authored(identity, original) : cleanSource(file).trace.copy();
      const markers: string[] = [];
      const inheritedRegions = wrap ? managedRegions(original, ['include', 'embed']) : [];
      const hasExcerpts = /@(?:end)?excerpt\b/.test(original);
      if (hasExcerpts) readExcerpts(original, identity, managedRegions(original, ['include', 'embed', 'nav', 'index', 'toc']));
      let contents = original;
      if (!wrap) {
        contents = cleanSource(file).body;
        const declarations = hasExcerpts ? readExcerpts(contents, identity, []) : undefined;
        if (section?.startsWith('excerpt:')) {
          const name = section.slice('excerpt:'.length);
          const range = declarations?.excerpts.get(name);
          if (!range) throw new Error('Missing excerpt: ' + identity + '#' + section);
          contents = selectPassage(contents, identity, section, range, trace);
        } else {
          trace.remove(declarations?.boundaries ?? []);
          for (const boundary of declarations?.boundaries.reverse() ?? []) contents = contents.slice(0, boundary.start) + contents.slice(boundary.end);
          contents = section ? selectPassage(contents, identity, section, undefined, trace) : trimBlankLines(contents, trace);
        }
      }
      Object.assign(absoluteTargets, remote.links(file, contents, trace));
      const replacements: { start: number; end: number; content: string; origin: SourceTrace['locate'] }[] = [];
      let expandedBytes = Buffer.byteLength(contents, 'utf8');
      visit(parseMarkdown(contents), node => {
        const directive = readCompositionDirective(contents, node);
        if (!directive) return;
        trace.at(directive.start, () => {
          if (!plan.operations.includes(directive.kind)) {
            if (remote.owner(file) && directive.standalone) throw new Error('Remote content has a nested directive. Use compose with both import operations.');
            return;
          }
          const { start, end, target: destination } = directive;
          if (inheritedRegions.some(region => start >= region.start && end <= region.end)) return;
          if (!directive.standalone) throw new Error('Composition directives must occupy a standalone line.');
          if (!destination || destination.startsWith('/') || (externalLink(destination) && !destination.startsWith('repo:'))) throw new Error(`Import must be a relative Markdown path: ${destination}`);
          const parsed = splitLink(destination);
          if (parsed.query) throw new Error(`Import queries are not supported: ${destination}`);
          if (directive.kind === 'include' && parsed.fragment) throw new Error('Include accepts a complete Markdown file; use embed for a heading section.');
          let target;
          try { target = resolveImport(file, destination); }
          catch (error) { throw new SourceResolutionError((error as Error).message); }
          if (!target.file.toLowerCase().endsWith('.md')) throw new Error(`Import must target a Markdown file: ${destination}`);
          const source = load(target.file);
          visits++;
          inputBytes += byteLengths.get(target.file)!;
          if (visits > maxImports || inputBytes > maxImportBytes) {
            exhausted = true;
            const limit = visits > maxImports ? 'maxImports=' + maxImports : 'maxImportBytes=' + maxImportBytes;
            throw new SourceResolutionError(
              'Plan import budget exceeded (' + limit + ') importing ' + destination +
              '. Reduce repeated imports or split the selected inputs.');
          }
          const alias = remote.owner(target.file);
          if (alias) {
            const metadata = parseMetadata(source);
            if (metadata.issues.length) throw new Error('Invalid remote metadata: ' + destination);
            if (sourceAudience(file) === (config.publicAudience ?? 'public')) {
              if (metadata.data.audience !== (config.publicAudience ?? 'public')) throw new Error('Public composition requires explicit public remote metadata: ' + destination);
              if (config.sources?.[alias].publish !== true) throw new Error('Public composition requires publish: true for ' + alias);
            }
          }
          if (sourceAudience(file) === (config.publicAudience ?? 'public')) {
            if (sourceAudience(target.file) !== (config.publicAudience ?? 'public')) throw new Error(`Public composition imports internal content: ${destination}`);
            if (config.publication?.requirePublicMarkerForCrossRoot && (remote.owner(file) !== remote.owner(target.file) || ownerRoot(file) !== ownerRoot(target.file))) {
              if (parseMetadata(source).data.audience !== (config.publicAudience ?? 'public')) throw new Error(`Public cross-root import requires explicit public audience metadata: ${destination}`);
              if (!hasPublicMarker(source)) throw new Error(`Public cross-root import requires <!-- @public -->: ${destination}`);
            }
          }
          const child = expand(target.file, [...stack, file], false, target.fragment || undefined);
          const payload = rebaseMarkdownReferences(child.contents, path.resolve(root, target.file), path.resolve(root, file), root, wrap ? absoluteTargets : undefined, false, child.trace);
          const provenance = cleanSource(target.file).provenance;
          const existingRegion = inheritedRegions.find(region => region.kind === directive.kind && region.start >= end && !contents.slice(end, region.start).trim());
          const ending = lineEnding(contents, existingRegion?.start ?? end);
          const opening = `<!-- mdcomposer:${directive.kind}:start source="${encodeURI(remote.provenance(target.file))}" sha256="${provenance}" -->`;
          const closing = `<!-- mdcomposer:${directive.kind}:end -->`;
          const rendered = generatedLines(payload, ending);
          const block = opening + ending + rendered + ending + closing;
          // At EOF Markdown can implicitly close a fence or HTML block. Probe
          // each insertion, even nested passages that travel without wrappers.
          const last = parseMarkdown(block).children?.at(-1);
          if (last?.type !== 'html' || last.position?.start.offset !== block.length - closing.length) {
            throw new SourceResolutionError(`Unsafe import boundary for ${destination}. Close Markdown fences and HTML blocks inside the imported passage.`);
          }
          if (wrap) markers.push(opening);
          const content = wrap ? existingRegion ? block : ending + block : payload;
          const replacementStart = wrap ? existingRegion?.start ?? end : start;
          const replacementEnd = wrap ? existingRegion?.end ?? end : end;
          expandedBytes += Buffer.byteLength(content, 'utf8') - Buffer.byteLength(contents.slice(replacementStart, replacementEnd), 'utf8');
          if (expandedBytes > (config.maxExpansionBytes ?? 10 * 1024 * 1024)) throw new Error(`Expanded document exceeds ${config.maxExpansionBytes ?? 10 * 1024 * 1024} bytes.`);
          const prefix = wrap ? (existingRegion ? 0 : ending.length) + opening.length + ending.length : 0;
          const origin = trace.imported(child.trace, start, prefix, rendered, wrap && ending === '\r\n');
          replacements.push({ start: replacementStart, end: replacementEnd, content, origin });
        });
      });
      trace.edit(replacements.map(({ start, end, content, origin }) => ({ start, end, length: content.length, origin })));
      for (const replacement of replacements.sort((a, b) => b.start - a.start)) contents = contents.slice(0, replacement.start) + replacement.content + contents.slice(replacement.end);
      if (Buffer.byteLength(contents, 'utf8') > (config.maxExpansionBytes ?? 10 * 1024 * 1024)) throw new Error(`Expanded document exceeds ${config.maxExpansionBytes ?? 10 * 1024 * 1024} bytes.`);
      if (wrap) expectedImports.set(file, markers);
      return { contents, trace };
    };
    const selected = (contents: string) => !config.audience || config.audience === 'all' || audienceOf(contents, config) === config.audience;
    const prepare = (file: string): string => {
      const original = load(file);
      if (!selected(original)) return original;
      if (publicProjection) {
        // Stale generated text has no independent audience. Every span must have a refresh path.
        const regions = managedRegions(original, ['include', 'embed', 'nav', 'index', 'toc'] as const);
        for (const region of regions) {
          if (region.kind === 'toc') {
            if (!plan.operations.includes('index')) throw new Error('Public projection must refresh page TOCs.');
          } else if (region.kind === 'nav' || region.kind === 'index') {
            const expected = path.basename(file) === 'index.md' ? 'index' : 'nav';
            if (region.kind !== expected || !plan.operations.includes('index')) throw new Error('Public projection must refresh navigation and index regions.');
          } else if (!plan.operations.includes(region.kind)) throw new Error(`Public projection must refresh ${region.kind} regions.`);
        }
        const inspected = inspectImportRegions(original);
        if (inspected.diagnostics.length) throw new Error(inspected.diagnostics[0].message);
        for (const region of inspected.regions) {
          if (!region.directive) throw new Error(`Public ${region.kind} region requires an adjacent matching directive.`);
          const marker = original.slice(region.start, original.indexOf('-->', region.start));
          const source = /\s+source="([^"]*)"/.exec(marker);
          const target = resolveImport(file, region.directive.target).file;
          const projectPath = publicationPrefix && !remote.owner(target) ? encodeURI(publicationPrefix + '/' + target) : undefined;
          if (source && source[1] !== encodeURI(remote.provenance(target)) && source[1] !== projectPath) {
            throw new Error(`Public ${region.kind} source does not match its directive.`);
          }
        }
      }
      const { contents, trace } = plan.operations.some(operation => operation === 'include' || operation === 'embed')
        ? expand(file, [], true) : { contents: original, trace: SourceTrace.authored(file, original) };
      traces.set(file, trace);
      return plan.operations.includes('metadata') ? trace.generated(contents, addMetadata(contents, file, config)) : contents;
    };
    const documents = new Map<string, string>();
    const updateGenerated = (file: string, contents: string, updated: string) => {
      traces.get(file)?.generated(contents, updated);
      documents.set(file, updated);
    };
    for (const file of files) {
      try {
        documents.set(file, prepare(file));
      } catch (error) {
        plan.diagnostics.push(message('composition', file, error));
        if (exhausted) return plan;
        documents.set(file, load(file));
      }
    }
    if (plan.operations.includes('index')) {
      const directories = new Set<string>();
      for (const file of files) {
        if (!selected(documents.get(file)!)) continue;
        const limit = path.resolve(root, ownerRoot(file));
        let directory = path.dirname(path.resolve(root, file));
        while (inside(limit, directory)) {
          directories.add(posix(path.relative(root, directory)) || '.');
          if (directory === limit) break;
          directory = path.dirname(directory);
        }
      }
      for (const directory of [...directories].sort((a, b) => b.length - a.length || a.localeCompare(b, 'en'))) {
        const index = posix(path.join(directory, 'index.md')).replace(/^\.\//, '');
        const existing = documents.get(index) ?? (fs.existsSync(safePath(root, index)) ? (publicProjection ? prepare(index) : load(index)) : undefined);
        if (existing !== undefined && !selected(existing)) {
          plan.diagnostics.push(message('index', index, new Error('Existing index belongs to a different audience.')));
          continue;
        }
        const children = [...documents.keys()].filter(file => posix(path.dirname(file)) === directory.replace(/^\.\//, '') || (directory === '.' && path.dirname(file) === '.')).filter(file => file !== index);
        const subdirectories = [...directories].filter(candidate => candidate !== directory && posix(path.dirname(candidate)) === directory);
        const rootPath = path.resolve(root, ownerRoot(index));
        const up = posix(path.relative(path.resolve(root, directory), path.dirname(path.resolve(root, directory))));
        const home = posix(path.relative(path.resolve(root, directory), rootPath));
        const lines: string[] = [];
        if (path.resolve(root, directory) !== rootPath) lines.push('## Navigation', '', `- [Home](${home ? `${home}/` : './'}index.md)`, `- [Up](${up || '.'}/index.md)`, '');
        const allowedChildren = children.filter(file => selected(documents.get(file)!)).filter(file => (parseMetadata(documents.get(file)!).data.index as Record<string, unknown> | undefined)?.include !== false);
        const descendantAudiences = [...documents].filter(([file]) => file !== index && inside(path.resolve(root, directory), path.resolve(root, file))).map(([, content]) => audienceOf(content, config));
        const indexAudience = config.audience && config.audience !== 'all' ? config.audience : descendantAudiences.length > 0 && descendantAudiences.every(audience => audience === (config.publicAudience ?? 'public')) ? (config.publicAudience ?? 'public') : (config.defaultAudience ?? 'internal');
        if (subdirectories.length) lines.push('## Subdirectories', '', ...subdirectories.sort().map(child => `- [${path.basename(child).replace(/[-_]/g, ' ')}](./${encodeURI(path.basename(child))}/index.md)`), '');
        if (allowedChildren.length) lines.push('## Pages', '', ...allowedChildren.sort().map(file => `- [${titleOf(documents.get(file)!, file).replace(/\[/g, '\\[').replace(/\]/g, '\\]')}](./${encodeURI(path.basename(file)).replace(/[()]/g, value => `%${value.charCodeAt(0).toString(16)}`)})`), '');
        const block = `<!-- mdcomposer:index:start -->\n\n${lines.length ? lines.join('\n').trimEnd() : '_No Markdown pages._'}\n\n<!-- mdcomposer:index:end -->`;
        try {
          if (existing !== undefined) {
            const regions = managedRegions(existing, ['index']);
            if (regions.length > 1) throw new Error('An index document may have only one generated index block.');
            if (regions.length) {
              const updated = existing.slice(0, regions[0].start) + generatedLines(block, lineEnding(existing, regions[0].start)) + existing.slice(regions[0].end);
              const trace = traces.get(index) ?? SourceTrace.authored(index, existing);
              traces.set(index, trace);
              trace.generated(existing, updated);
              documents.set(index, trace.generated(updated, addMetadata(updated, index, { ...config, defaultAudience: indexAudience })));
            }
          } else {
            let created = `# ${directory === '.' ? 'Documentation index' : path.basename(directory).replace(/[-_]/g, ' ')}\n\n${block}\n`;
            created = addMetadata(created, index, { ...config, defaultAudience: indexAudience });
            documents.set(index, created);
          }
        } catch (error) { plan.diagnostics.push(message('index', index, error)); }
      }
      for (const file of files.filter(file => path.basename(file) !== 'index.md' && selected(documents.get(file)!))) {
        try {
          const contents = documents.get(file)!;
          const regions = managedRegions(contents, ['nav']);
          if (regions.length > 1) throw new Error('A document may have only one generated navigation block.');
          const relativeHome = posix(path.relative(path.dirname(path.resolve(root, file)), path.resolve(root, ownerRoot(file))));
          const block = `<!-- mdcomposer:nav:start -->\n[Home](${relativeHome ? `${relativeHome}/` : './'}index.md) | [Up](./index.md)\n<!-- mdcomposer:nav:end -->`;
          if (regions.length) updateGenerated(file, contents, contents.slice(0, regions[0].start) + generatedLines(block, lineEnding(contents, regions[0].start)) + contents.slice(regions[0].end));
          else {
            const { end } = pageHeader(contents);
            const ending = lineEnding(contents, end);
            const prefix = contents.slice(0, end);
            const afterHeading = prefix.trim() && !prefix.endsWith('\n');
            updateGenerated(file, contents, prefix + (afterHeading ? ending + ending : '') + generatedLines(block, ending) + (afterHeading ? '' : ending + ending) + contents.slice(end));
          }
        } catch (error) { plan.diagnostics.push(message('navigation', file, error)); }
      }
      const project = outlineSettings(config.toc);
      if ((project?.minDepth ?? 2) > (project?.maxDepth ?? 6)) throw new Error('toc.minDepth exceeds maxDepth.');
      for (const [file, contents] of documents) {
        if (!selected(contents) || (config.toc === undefined && !publicProjection)) continue;
        try {
          const regions = managedRegions(contents, ['include', 'embed', 'nav', 'index', 'toc']);
          const options = path.basename(file) === 'index.md' ? undefined : project;
          updateGenerated(file, contents, refreshOutline(contents, regions, options, lineEnding(contents)));
        } catch (error) { plan.diagnostics.push(message('toc', file, error)); }
      }
    }
    for (const target of targetMap.values()) {
      if (!documents.has(target) && !fs.existsSync(safePath(root, target))) throw new Error(`Composition targetMap target does not exist: ${target}`);
    }
    plan.diagnostics.push(...lintVirtual(root, documents, [...documents.keys()], config, load, traces).diagnostics);
    const projected = new Map<string, string>();
    const destinations = new Map([...documents].filter(([, contents]) => selected(contents)));
    const outputTargets = options.outputDir ? Object.fromEntries([...destinations.keys()].map(file => [path.resolve(root, file), path.resolve(root, options.outputDir!, file)])) : undefined;
    for (const [file, contents] of destinations) {
      const destination = options.outputDir ? posix(path.join(options.outputDir, file)) : file;
      if (sourceCache(destination)) throw new Error('Cannot write composition output to the source cache.');
      const absolute = safePath(root, destination);
      if (options.outputDir && inside(path.resolve(root, options.outputDir), path.resolve(root, file))) throw new Error('Output directory overlaps composition inputs.');
      const trace = traces.get(file)?.copy();
      const relocated = options.outputDir ? rebaseMarkdownReferences(contents, path.resolve(root, file), absolute, root, outputTargets, true, trace) : contents;
      if (options.outputDir && trace) traces.set(destination, trace);
      try {
        const tree = parseMarkdown(relocated);
        const regions = managedRegions(relocated, ['include', 'embed', 'nav', 'index', 'toc'] as const, tree);
        const expected = expectedImports.get(file);
        if (expected) {
          const active = regions.filter(region => (region.kind === 'include' || region.kind === 'embed') && plan.operations.includes(region.kind));
          const owner = importOwners(relocated, tree);
          if (active.length !== expected.length || active.some((region, i) => !owner(region) || !relocated.startsWith(expected[i], region.start))) {
            throw new Error('Projected import boundary does not match its owning directive. Check generated markers and surrounding Markdown.');
          }
        }
      } catch (error) {
        plan.diagnostics.push(message('managed-regions', file, error));
        continue;
      }
      projected.set(destination, relocated);
      const before = fs.existsSync(absolute) ? fs.readFileSync(absolute, 'utf8') : undefined;
      if (before !== relocated) plan.changes.push({ path: destination, beforeHash: before === undefined ? null : sha256(fs.readFileSync(absolute)), content: relocated });
    }
    if (options.outputDir) plan.diagnostics.push(...lintVirtual(root, new Map([...documents, ...projected]), [...projected.keys()], config, load, traces).diagnostics);
    plan.changes.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  } catch (error) { plan.diagnostics.push(message('filesystem', '', error)); }
  if (publicProjection && plan.diagnostics.some(item => item.severity === 'error')) plan.changes = [];
  return plan;
};
