import { LocatedError } from './source-trace.util.js';
import { bundleTarget } from './link-target.service.js';
import { readBundle, writeDistribution } from './bundle.service.js';
import { inside, safePath, safeRoot } from './filesystem.util.js';
import { destinationRanges, extractMarkdownLinks, splitLink } from './markdown.parser.js';

export type DestinationConfig =
  | { kind: 'static'; base: string }
  | { kind: 'map'; routes: Record<string, string>; anchors?: Record<string, string> };

export interface TransformOptions {
  root: string;
  inputDir: string;
  outputDir: string;
  config: DestinationConfig;
  dryRun?: boolean;
}

const encode = (value: string) => encodeURIComponent(value).replace(/[()]/g, c => c === '(' ? '%28' : '%29');

const staticRoute = (base: string, file: string) => {
  const route = file.replace(/(^|\/)index\.md$/i, '$1').replace(/\.md$/i, '/');
  return base + route.split('/').map(encode).join('/');
};

// Require unambiguous path segments. The URL parser alone silently normalizes dot segments.
const routeKey = (route: string): string => {
  if (typeof route !== 'string' || !/^(?:\/(?!\/)|https:\/\/[a-z0-9.-]+(?::[0-9]+)?(?:\/|$))/.test(route) ||
      /[\s\\?#<>"()&\x00-\x1f]|%(?:2f|5c|25|23|3f)/i.test(route)) throw new Error('Unsafe destination route');
  if (route.replace(/^https:\/\//, '').includes('//')) throw new Error('Unsafe destination route');
  const url = new URL(route, 'https://relative.invalid');
  const decoded = decodeURIComponent(route);
  if (url.username || url.password || /[\x00-\x1f]|(?:^|\/)\.{1,2}(?:\/|$)/.test(decoded)) throw new Error('Unsafe destination route');
  return url.origin + decodeURIComponent(url.pathname).normalize().toLowerCase().replace(/\/$/, '');
};

const dictionary = (value: unknown) => value !== null && typeof value === 'object' && !Array.isArray(value);

export const transformBundle = ({ root, inputDir, outputDir, config, dryRun }: TransformOptions) => {
  root = safeRoot(root);
  const input = safeRoot(safePath(root, inputDir));
  const output = safePath(root, outputDir);
  if (inside(input, output) || inside(output, input)) throw new Error('Destination overlaps the portable bundle.');
  const { files, manifest } = readBundle(input);
  const projected = new Map(files);
  projected.delete('manifest.json');
  const paths = new Set(projected.keys());
  const routes = new Map<string, string>();
  const owners = new Map<string, string>();
  const anchors = new Map<string, string>();
  if (!dictionary(config) || Object.keys(config).some(key =>
      !(config.kind === 'static' ? ['kind', 'base'] : ['kind', 'routes', 'anchors']).includes(key))) {
    throw new Error('Expected a declarative static or map configuration.');
  }
  if (config.kind === 'static') {
    if (typeof config.base !== 'string' || !config.base.startsWith('/') || !config.base.endsWith('/')) throw new Error('Expected /base/ for static output.');
    routeKey(config.base);
  } else if (config.kind === 'map' && dictionary(config.routes) && (config.anchors === undefined || dictionary(config.anchors))) {
    for (const name of Object.keys(config.routes)) if (!paths.has(name)) throw new Error('Unknown or excluded destination: ' + name);
    for (const [key, value] of Object.entries(config.anchors ?? {})) {
      if (typeof value !== 'string' || !value || /[\s#\x00-\x1f]/.test(value)) throw new Error('Invalid anchor: ' + key);
      anchors.set(key, value);
    }
  } else throw new Error('Select static or map with declarative routes.');
  const outstanding = new Set(anchors.keys());
  for (const doc of manifest.documents) {
    const seen = new Set<string>();
    for (const { slug } of doc.headings) {
      const key = doc.path + '#' + slug;
      outstanding.delete(key);
      const id = anchors.get(key) ?? slug;
      if (seen.has(id)) throw new Error('Ambiguous destination anchor: ' + key);
      seen.add(id);
    }
  }
  if (outstanding.size) throw new Error('Unknown destination anchor: ' + [...outstanding][0]);

  const routeFor = (name: string) => {
    const route = config.kind === 'static' ? staticRoute(config.base, name)
      : Object.hasOwn(config.routes, name) ? config.routes[name] : undefined;
    if (!route) throw new Error('Missing destination mapping: ' + name);
    const key = routeKey(route);
    const owner = owners.get(key);
    if (owner && owner !== name) throw new Error('Ambiguous destination for ' + owner + ' and ' + name);
    owners.set(key, name);
    routes.set(name, route);
    return route;
  };
  const rewrites: { path: string; line: number; column: number; from: string; to: string }[] = [];
  for (const { path } of manifest.documents) {
    const text = files.get(path)!.toString('utf8');
    const ranges = destinationRanges(text);
    const edits: { start: number; end: number; to: string }[] = [];
    for (const link of extractMarkdownLinks(text)) {
      if (link.kind === 'reference') continue; // Only its definition owns a destination token.
      try {
        const resolved = bundleTarget(path, link, paths);
        if (resolved.kind === 'external') continue;
        const { file: target, fragment: slug } = resolved;
        const { query, fragment } = splitLink(link.destination);
        const hash = fragment ? '#' + encode(anchors.get(target + '#' + slug) ?? slug) : '';
        const suffix = query.replace(/[()<>\s\\]/g, encode).replace(/&/g, '&amp;') + hash;
        const to = routeFor(target) + suffix;
        const range = ranges.filter(r => r.start >= link.start && r.end <= link.end).at(-1);
        if (!range) throw new Error('Expected a nonempty destination');
        edits.push({ ...range, to });
        rewrites.push({ path, line: link.line, column: link.column, from: link.destination, to });
      } catch (error) {
        throw new LocatedError({ path, line: link.line, column: link.column }, path + ':' + link.line + ':' + link.column + ' (' + config.kind + ') ' + link.destination + ' ' + (error as Error).message, 'refusal');
      }
    }
    let result = text;
    for (const edit of edits.sort((a,b) => b.start - a.start)) result = result.slice(0, edit.start) + edit.to + result.slice(edit.end);
    projected.set(path, Buffer.from(result));
  }
  for (const file of paths) routeFor(file);
  const inventory = {
    product: manifest.product, version: manifest.version, revision: manifest.revision,
    routes: Object.fromEntries([...routes].sort(([a], [b]) => a < b ? -1 : 1)),
    anchors: Object.fromEntries([...anchors].sort(([a], [b]) => a < b ? -1 : 1))
  };
  if (paths.has('routes.json')) throw new Error('Reserved destination: routes.json');
  projected.set('routes.json', Buffer.from(JSON.stringify(inventory, null, 2) + '\n'));
  const current = readBundle(input);
  for (const [name, bytes] of files) if (!current.files.get(name)?.equals(bytes)) throw new Error('Changed bundle input: ' + name);
  return { changed: writeDistribution(root, outputDir, projected, dryRun), rewrites, ...inventory };
};
