import fs from 'node:fs';
import path from 'node:path';
import type { MarkdownLink } from './composer.types.js';
import { inside, posix, safePath } from './filesystem.util.js';
import { decodePath, externalLink, splitLink } from './markdown.parser.js';

export type LinkUse = Pick<MarkdownLink, 'kind' | 'referenceKind' | 'destination'>;
type Target = { kind: 'external' } | {
  kind: 'document' | 'asset' | 'attachment' | 'directory';
  file: string;
  fragment: string;
};

export const relativeTarget = (root: string, source: string, destination: string, validatePath = true) => {
  const parts = splitLink(destination);
  if (externalLink(destination)) throw new Error(`External imports are not allowed: ${destination}`);
  const pathname = decodePath(parts.pathname);
  const absolute = pathname.startsWith('/') ? path.resolve(root, `.${pathname}`) : pathname ? path.resolve(root, path.dirname(source), pathname) : path.resolve(root, source);
  if (!inside(root, absolute)) throw new Error(`Reference leaves repository root: ${destination}`);
  const file = posix(path.relative(root, absolute)) || '.';
  const directoryOnly = pathname.endsWith('/');
  if (validatePath && directoryOnly) throw new Error('Import must target a Markdown file: ' + destination);
  if (validatePath) safePath(root, file);
  return { file, fragment: decodePath(parts.fragment), directoryOnly };
};

export const sourceCache = (file: string) => /(^|[\\/])\.mdcomposer([\\/]|$)/i.test(file);
export const markdownAsset = (file: string) => /\.(?:md|mdx|markdown|mdown|mkdn|mkd)$/i.test(file);

const indexes = (file: string) => ['index.md', 'README.md'].map(name => path.posix.join(file, name));

type LocalLookup = {
  root: string;
  lookup: (file: string, directoryOnly: boolean) => { file: string; directory: boolean };
};

const resolve = (source: string, link: LinkUse, store: LocalLookup | Set<string>, isPublic: boolean): Target => {
  const { destination } = link;
  if (!destination) throw new Error('Expected a nonempty destination');
  const portable = store instanceof Set;
  if (portable && /[\x00-\x1f\\]|^\s/.test(destination)) throw new Error('Unsafe URL: ' + destination);
  if (externalLink(destination)) {
    if (portable && !/^(?:https?:\/\/|mailto:|tel:|\/\/)/i.test(destination)) throw new Error('Unsafe or unsupported URL: ' + destination);
    return { kind: 'external' };
  }
  let file: string;
  let fragment: string;
  let directory = false;
  let directoryOnly = false;
  if (portable) {
    const parts = splitLink(destination);
    const pathname = decodeURIComponent(parts.pathname);
    if (pathname.startsWith('/') || pathname.includes('\\')) throw new Error('Expected a relative bundle link: ' + destination);
    file = pathname ? path.posix.join(path.posix.dirname(source), pathname) : source;
    fragment = decodeURIComponent(parts.fragment);
  } else {
    ({ file, fragment, directoryOnly } = relativeTarget(store.root, source, destination, false));
  }
  if (isPublic && sourceCache(file)) {
    throw new Error('Public links cannot target the source cache. Map this reference to a reviewed local file: ' + destination);
  }
  if (portable) {
    const choices = [file, ...indexes(file)];
    if (!path.posix.extname(file) && !file.endsWith('/')) choices.push(file + '.md');
    const found = choices.filter(candidate => store.has(candidate));
    if (!found.length) throw new Error('Excluded or undeclared bundle target: ' + destination);
    if (found.length > 1) throw new Error('Ambiguous bundle target: ' + destination);
    file = found[0];
  } else {
    ({ file, directory } = store.lookup(file, directoryOnly));
  }
  const kind = directory ? 'directory' : /\.md$/i.test(file) ? 'document' : portable ? 'asset' : 'attachment';
  if ((link.kind === 'image' || link.referenceKind === 'image') && (directory || markdownAsset(file))) {
    throw new Error('Image must target an asset: ' + destination);
  }
  if (directory && fragment) throw new Error('Cannot validate heading fragment in a directory without index.md or README.md: ' + destination);
  return { kind, file, fragment };
};

export const bundleTarget = (source: string, link: LinkUse, paths: Set<string>) => resolve(source, link, paths, true);

// Filesystem observations belong to one immutable projection. Role and public
// access are always checked for each use, even when the same path recurs.
export const localTargets = (root: string, documents: Map<string, string>) => {
  const kinds = new Map<string, 'file' | 'directory' | 'missing'>();
  const kind = (file: string) => {
    if (!kinds.has(file)) {
      const absolute = safePath(root, file);
      const stat = fs.statSync(absolute, { throwIfNoEntry: false });
      kinds.set(file, documents.has(file) || stat?.isFile() ? 'file' : stat?.isDirectory() ? 'directory' : 'missing');
    }
    return kinds.get(file)!;
  };
  const lookup = (file: string, directoryOnly: boolean) => {
    const type = kind(file);
    if (type === 'directory') {
      const index = indexes(file).find(candidate => kind(candidate) === 'file');
      return { file: index ?? file, directory: !index };
    }
    if (directoryOnly) throw new Error('Expected a directory: ' + file + '/');
    if (type === 'file') return { file, directory: false };
    if (!path.extname(file) && kind(file + '.md') === 'file') return { file: file + '.md', directory: false };
    throw new Error('Missing local target: ' + file);
  };
  return (source: string, link: LinkUse, isPublic: boolean) => resolve(source, link, { root, lookup }, isPublic);
};
