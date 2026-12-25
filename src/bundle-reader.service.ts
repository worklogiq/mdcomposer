import { readCompositionDirective } from './control.parser.js';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { checkDirectory, checkInventory, portablePath } from './distribution.util.js';
import { safePath, safeRoot, sha256 } from './filesystem.util.js';
import { externalLink, extractMarkdownLinks, headingMap, parseMarkdown, splitLink } from './markdown.parser.js';
import type { BundleConfig, BundleDocument, BundleManifest } from './bundle.types.js';

const label = (value: string, name: string): string => {
  if (typeof value !== 'string' || !value.trim() || /[\x00-\x1f]/.test(value)) throw new Error('Invalid bundle ' + name);
  return value;
};

const ordered = <T>(values: Record<string, T> = {}): [string, T][] => {
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Expected bundle mapping.');
  return Object.keys(values).sort().map(key => [label(key, 'mapping key'), values[key]]);
};

export const resolveBundleLink = (source: string, destination: string, paths: Set<string>): string | undefined => {
  if (/[\x00-\x1f\\]|^\s/.test(destination)) throw new Error('Unsafe URL: ' + destination);
  if (externalLink(destination)) {
    if (/^(?:https?:\/\/|mailto:|tel:|\/\/)/i.test(destination)) return;
    throw new Error('Unsafe or unsupported URL: ' + destination);
  }
  const pathname = decodeURIComponent(splitLink(destination).pathname);
  if (!pathname) return source;
  if (pathname.startsWith('/') || pathname.includes('\\')) throw new Error('Expected a relative bundle link: ' + destination);
  const file = path.posix.join(path.posix.dirname(source), pathname);
  const choices = [file, path.posix.join(file, 'index.md'), path.posix.join(file, 'README.md')];
  if (!path.posix.extname(file)) choices.push(file + '.md');
  const found = choices.filter(candidate => paths.has(candidate));
  if (!found.length) throw new Error('Excluded or undeclared bundle target: ' + destination);
  if (found.length > 1) throw new Error('Ambiguous bundle target: ' + destination);
  return found[0];
};

const describe = (file: string, bytes: Buffer): BundleDocument => {
  const text = bytes.toString('utf8');
  if (!Buffer.from(text).equals(bytes)) throw new Error('Invalid Markdown encoding: ' + file);
  const tree = parseMarkdown(text);
  let start: number | undefined;
  let toc: BundleDocument['toc'];
  for (const node of tree.children ?? []) {
    if (node.type !== 'html' || !node.position) continue;
    const comment = node.value?.trim();
    if (comment === '<!-- mdcomposer:toc:start -->') {
      if (toc || start !== undefined) throw new Error('Duplicate bundle TOC: ' + file);
      start = node.position.start.offset;
    }
    if (comment === '<!-- mdcomposer:toc:end -->') {
      if (start === undefined) throw new Error('Unexpected TOC end: ' + file);
      toc = { start, end: node.position.end.offset! };
      start = undefined;
    }
    if (readCompositionDirective(text, node)?.standalone) throw new Error('Unresolved import in ' + file + ':' + node.position.start.line);
  }
  if (start !== undefined) throw new Error('Unclosed bundle TOC: ' + file);
  const outline = headingMap(text, tree).map(({ depth, slug, text }) => ({ depth, slug, text }));
  const title = outline.find(item => item.depth === 1)?.text || outline[0]?.text || path.posix.basename(file, '.md');
  return { id: file, path: file, title, headings: outline, ...(toc && { toc }), sha256: sha256(bytes) };
};

export const createManifest = (config: BundleConfig, load: (file: string) => Buffer): BundleManifest => {
  const { product, version, revision, documents: names, entry = 'index.md' } = config;
  label(product, 'product');
  label(version, 'version');
  label(revision, 'revision');
  if (!Array.isArray(names) || !names.length || names.some(name => !/\.md$/i.test(portablePath(name))) || !names.includes(entry)) {
    throw new Error('Bundle needs Markdown documents and a selected entry: ' + entry);
  }
  const ids = new Set<string>(names);
  const assetPaths: string[] = [];
  const asset = (file: string) => {
    if (/\.(?:md|mdx|markdown|mdown|mkdn|mkd)$/i.test(portablePath(file))) throw new Error('Cannot publish Markdown as an asset: ' + file);
    assetPaths.push(file);
    return { path: file, sha256: sha256(load(file)) };
  };
  const assets = (config.assets ?? []).map(({ id, path, variants }) => {
    if (ids.has(label(id, 'asset ID'))) throw new Error('Duplicate asset ID: ' + id);
    ids.add(id);
    return { id, ...asset(path), variants: Object.fromEntries(ordered(variants).map(([key, name]) => [key, asset(name)])) };
  }).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  checkInventory([...names, ...assetPaths, 'manifest.json']);
  const paths = new Set([...names, ...assetPaths]);
  const documents = names.map(name => describe(name, load(name)));
  const entries = new Map(documents.map(doc => [doc.id, doc]));
  const validate = (file: string, destination: string) => {
    const target = resolveBundleLink(file, destination, paths);
    const fragment = splitLink(destination).fragment;
    if (target && fragment && entries.has(target) && !entries.get(target)!.headings.some(item => item.slug === decodeURIComponent(fragment))) {
      throw new Error('Missing bundle heading: ' + destination);
    }
    return target;
  };
  for (const name of names) {
    for (const link of extractMarkdownLinks(load(name).toString('utf8'))) {
      try {
        if (link.unresolvedReference) throw new Error('Missing definition: ' + link.unresolvedReference);
        validate(name, link.destination);
      } catch (error) {
        throw new Error(name + ':' + link.line + ':' + link.column + ' ' + (error as Error).message);
      }
    }
  }
  const contexts = Object.fromEntries(ordered(config.contexts).map(([key, destination]) => {
    const target = validate('index.md', label(destination, 'context'));
    if (!target || !entries.has(target) || !splitLink(destination).pathname) throw new Error('Invalid bundle context: ' + key);
    return [key, destination];
  }));
  const navigation = names.map(id => {
    const directory = path.posix.dirname(id);
    const parent = id === 'index.md' ? null : path.posix.join(directory, path.posix.basename(id) === 'index.md' ? '..' : '.', 'index.md');
    if (parent && !entries.has(parent)) throw new Error('Missing navigation parent: ' + parent);
    return { id, parent };
  });
  return { schemaVersion: 1, product, version, revision, entry, documents, assets, navigation, contexts };
};

export const readBundle = (root: string): { manifest: BundleManifest; files: Map<string, Buffer> } => {
  const directory = safeRoot(root);
  const files = new Map<string, Buffer>();
  const load = (name: string) => {
    if (!files.has(name)) {
      const file = safePath(directory, portablePath(name));
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error('Missing bundle file: ' + name);
      files.set(name, fs.readFileSync(file));
    }
    return files.get(name)!;
  };
  const manifest = JSON.parse(load('manifest.json').toString('utf8')) as BundleManifest;
  if (manifest?.schemaVersion !== 1) throw new Error('Unsupported bundle schema.');
  if (!Array.isArray(manifest.documents) || !Array.isArray(manifest.assets) ||
      !Array.isArray(manifest.navigation) ||
      manifest.documents.some(doc => !doc || !Array.isArray(doc.headings)) ||
      manifest.assets.some(asset => !asset || !asset.variants || Object.values(asset.variants).some(file => !file))) {
    throw new Error('Malformed schema-1 bundle inventory.');
  }
  const expected = createManifest({
    product: manifest.product, version: manifest.version, revision: manifest.revision, entry: manifest.entry,
    documents: manifest.documents.map(doc => doc.path), contexts: manifest.contexts,
    assets: manifest.assets.map(item => ({
      id: item.id, path: item.path,
      variants: Object.fromEntries(ordered(item.variants).map(([key, file]) => [key, file.path]))
    }))
  }, load);
  if (!isDeepStrictEqual(manifest, expected)) throw new Error('Bundle integrity or metadata mismatch.');
  checkDirectory(directory, new Set(files.keys()));
  return { manifest, files };
};
