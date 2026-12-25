import { authorControl } from './control.parser.js';
import fs from 'node:fs';
import { createManifest } from './bundle-reader.service.js';
import { inspectImportRegions, planWithinRoot } from './composer.service.js';
import { checkInventory, portablePath, writeDistribution } from './distribution.util.js';
import { inside, safePath, safeRoot, sha256 } from './filesystem.util.js';
import { frontmatterLength, parseMarkdown, parseMetadata } from './markdown.parser.js';
import type { BundleManifest, BundleOptions } from './bundle.types.js';
import type { ComposerConfig } from './composer.types.js';

export { readBundle, resolveBundleLink } from './bundle-reader.service.js';
export { writeDistribution } from './distribution.util.js';

const checkOptions = (value: object, allowed: string[]) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a bundle configuration object.');
  for (const key of Object.keys(value)) if (!allowed.includes(key)) throw new Error('Unknown bundle option: ' + key);
};

// Drop authoring controls, retaining the expanded content and reader navigation.
const publicText = (name: string, contents: string): string => {
  const tree = parseMarkdown(contents);
  const metadata = parseMetadata(contents, tree);
  if (metadata.issues.length || metadata.data.audience !== 'public') throw new Error('Expected public audience metadata: ' + name);
  const ranges: { start: number; end: number }[] = [];
  const header = frontmatterLength(contents);
  if (header) ranges.push({ start: 0, end: header });
  const { regions, diagnostics } = inspectImportRegions(contents);
  if (diagnostics.length) throw new Error(name + ' ' + diagnostics[0].message);
  for (const region of regions) {
    if (!region.directive) throw new Error('Unowned generated import in ' + name);
    ranges.push(region.directive);
    ranges.push({ start: region.start, end: contents.indexOf('-->', region.start) + 3 },
      { start: contents.lastIndexOf('<!--', region.end), end: region.end });
  }
  for (const node of tree.children ?? []) {
    const kind = authorControl(node)?.kind;
    if (node.position && (kind === 'metadata' || kind === 'public' || kind === 'excerpt' || kind === 'endexcerpt')) {
      ranges.push({ start: node.position.start.offset!, end: node.position.end.offset! });
    }
  }
  let end = 0;
  let text = '';
  for (const range of ranges.sort((a, b) => a.start - b.start)) {
    if (range.start > end) text += contents.slice(end, range.start);
    end = Math.max(end, range.end);
  }
  return text + contents.slice(end);
};

export const bundleDocuments = ({root, config, outputDir, dryRun}: BundleOptions): { manifest: BundleManifest; changed: string[] } => {
  checkOptions(config, ['product', 'version', 'revision', 'source', 'documents', 'entry', 'assets', 'contexts', 'toc', 'sources', 'maxImports', 'maxImportBytes']);
  if (config.assets !== undefined && !Array.isArray(config.assets)) throw new Error('Expected an assets array.');
  const declared = new Set<string>();
  for (const item of config.assets ?? []) {
    checkOptions(item, ['id', 'path', 'variants']);
    declared.add(item.path);
    for (const file of Object.values(item.variants ?? {})) declared.add(file);
  }
  const repository = safeRoot(root);
  const source = safeRoot(safePath(repository, portablePath(config.source ?? 'docs/public')));
  const output = safePath(repository, outputDir);
  if (inside(source, output) || inside(output, source)) throw new Error('Bundle output overlaps the public source.');
  if (!Array.isArray(config.documents) || !config.documents.length || config.documents.some(file => !/\.md$/i.test(portablePath(file)))) {
    throw new Error('Select public Markdown files with a nonempty documents array.');
  }
  checkInventory(config.documents);
  for (const name of config.documents) {
    const file = safePath(source, name);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error('Missing public document: ' + name);
  }
  const composition: ComposerConfig = {
    audience: 'public', toc: config.toc, sources: config.sources,
    maxImports: config.maxImports, maxImportBytes: config.maxImportBytes
  };
  const plan = planWithinRoot({ root: source, inputs: config.documents, config: composition }, config.source ?? 'docs/public');
  if (plan.diagnostics.some(item => item.severity === 'error')) {
    throw new Error(plan.diagnostics.map(d => [d.path, d.line, d.column].filter(Boolean).join(':') + ' ' + d.message).join('\n'));
  }
  const documents = [...config.documents];
  for (const file of Object.keys(plan.sources)) {
    if (config.sources && Object.hasOwn(plan.sources, '.mdcomposer/sources.lock.json') &&
        (file === '.mdcomposer/sources.lock.json' || file.startsWith('.mdcomposer/sources/'))) continue;
    if (!documents.includes(file) && (/\.md$/i.test(file) || !declared.has(file))) throw new Error('Unselected Markdown dependency: ' + file);
  }
  const projected = new Map(plan.changes.map(item => [item.path, item.content]));
  for (const change of plan.changes) {
    if (change.beforeHash === null) documents.push(change.path);
  }
  const files = new Map<string, Buffer>();
  for (const file of documents) {
    const contents = projected.get(file) ?? fs.readFileSync(safePath(source, file), 'utf8');
    files.set(file, Buffer.from(publicText(file, contents)));
  }
  const manifest = createManifest({ ...config, documents }, name => {
    if (!files.has(name)) {
      const file = safePath(source, name);
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error('Missing declared asset: ' + name);
      const bytes = fs.readFileSync(file);
      files.set(name, bytes);
      if (Object.hasOwn(plan.sources, name) && plan.sources[name] !== sha256(bytes)) throw new Error('Stale mapped asset: ' + name);
      Object.defineProperty(plan.sources, name, {value: sha256(bytes), enumerable: true});
    }
    return files.get(name)!;
  });
  files.set('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
  for (const [name, hash] of Object.entries(plan.sources)) {
    if (sha256(fs.readFileSync(safePath(source, name))) !== hash) throw new Error('Stale bundle source: ' + name);
  }
  for (const change of plan.changes) {
    if (change.beforeHash === null && fs.existsSync(safePath(source, change.path))) throw new Error('New index conflicts with source: ' + change.path);
  }
  return { manifest, changed: writeDistribution(repository, outputDir, files, dryRun) };
};
