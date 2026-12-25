import type { SourceTrace } from './source-trace.util.js';
import fs from 'node:fs';
import path from 'node:path';
import type { AcquisitionOptions, ComposePlan, RepositorySource } from './composer.types.js';
import { safePath, safeRoot, sha256 } from './filesystem.util.js';
import { githubAdapter } from './github.service.js';
import { decodePath, externalLink, extractMarkdownLinks, splitLink } from './markdown.parser.js';

const lockFile = '.mdcomposer/sources.lock.json';
const commitId = /^[a-f0-9]{40}$/;
const identifier = /^[a-z][a-z0-9-]{0,62}$/;
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const safeName = (name: string): boolean => /^[\p{L}\p{N}_. -]+$/u.test(name) && !/[. ]$/.test(name)
  && !/^(con|prn|aux|nul|com\d|lpt\d|\.git|\.mdcomposer)(\.|$)/i.test(name);
const validPath = (file: string): boolean => typeof file === 'string' && file.length <= 512 && file.split('/').every(safeName);
const cacheFile = (alias: string, commit: string, file: string) => '.mdcomposer/sources/' + alias + '/' + commit + '/' + file;

interface Pin { provider: string; repository: string; ref: string; commit: string; files: Record<string, string> }
type Pins = Record<string, Pin>;
const serialize = (pins: Pins) => JSON.stringify({ format: 1, sources: pins }, null, 2) + '\n';

const validateSources = (sources: AcquisitionOptions['sources']) => {
  if (!isRecord(sources) || !Object.keys(sources).length) throw new Error('Configure at least one repository in sources.');
  const aliases = Object.keys(sources).sort();
  let count = 0;
  for (const alias of aliases) {
    const source = sources[alias];
    if (!identifier.test(alias) || !safeName(alias) || !isRecord(source) || Object.keys(source).some(key => !['repository', 'ref', 'provider', 'paths', 'links', 'publish'].includes(key))) throw new Error('Invalid source alias or settings.');
    if (source.publish !== undefined && typeof source.publish !== 'boolean') throw new Error('Expected a boolean publish setting for ' + alias);
    const { repository, ref, provider = 'github', paths, links = {} } = source;
    if (typeof repository !== 'string' || repository.length > 256 || !/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(repository)
      || typeof provider !== 'string' || !identifier.test(provider)) throw new Error('Invalid repository or provider for ' + alias);
    if (typeof ref !== 'string' || ref.length > 256 || (!commitId.test(ref) && (!/^(branch|tag):[a-zA-Z0-9_-][a-zA-Z0-9_./-]*$/.test(ref)
      || /\.\.|\/\/|\/\.|[./]$|\.lock(\/|$)/.test(ref)))) throw new Error('Expected branch:name, tag:name or full commit SHA for ' + alias);
    if (!Array.isArray(paths) || !paths.length || paths.some(file => !validPath(file) || !/\.md$/i.test(file))
      || new Set(paths.map(file => file.toLowerCase())).size !== paths.length) throw new Error('Expected distinct relative Markdown paths for ' + alias);
    if (!isRecord(links) || Object.entries(links).some(([file, local]) => !validPath(file) || !validPath(local))) throw new Error('Invalid local link map for ' + alias);
    count += paths.length;
  }
  if (count > 32) throw new Error('At most 32 source documents per configuration.');
  return aliases;
};

const readLock = (root: string, plan: ComposePlan): Pins => {
  const absolute = safePath(root, lockFile);
  if (!fs.existsSync(absolute)) return Object.create(null);
  const stat = fs.statSync(absolute);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 128 * 1024) throw new Error('Invalid or oversized repository source lock.');
  const bytes = fs.readFileSync(absolute);
  plan.sources[lockFile] = sha256(bytes);
  try {
    const value = JSON.parse(bytes.toString('utf8'));
    if (!isRecord(value.sources) || serialize(value.sources) !== bytes.toString('utf8').replace(/\r\n/g, '\n')) throw new Error();
    for (const pin of Object.values<Pin>(value.sources)) {
      if (!isRecord(pin) || !isRecord(pin.files) || typeof pin.commit !== 'string' || !commitId.test(pin.commit)
        || Object.values(pin.files).some(hash => typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash))) throw new Error();
    }
    return value.sources;
  } catch { throw new Error('Invalid repository source lock. Restore the reviewed ' + lockFile); }
};

const matches = (pin: Pin | undefined, source: RepositorySource) => pin && pin.repository === source.repository
  && pin.provider === (source.provider ?? 'github') && pin.ref === source.ref && (!commitId.test(pin.ref) || pin.commit === pin.ref)
  && JSON.stringify(Object.keys(pin.files).sort()) === JSON.stringify([...source.paths].sort());

const verifyCache = (plan: ComposePlan, file: string, hash: string): boolean => {
  const absolute = safePath(plan.root, file);
  if (!fs.existsSync(absolute)) return false;
  const stat = fs.statSync(absolute);
  if (!stat.isFile() || stat.size > 1024 * 1024 || sha256(fs.readFileSync(absolute)) !== hash) throw new Error('Source integrity mismatch: ' + file);
  plan.sources[file] = hash;
  return true;
};

export const planAcquisition = async (options: AcquisitionOptions): Promise<ComposePlan> => {
  const plan: ComposePlan = { root: safeRoot(options.root), format: 1, changes: [], diagnostics: [], sources: {}, operations: [] };
  const { sources, refresh, githubAuth } = options;
  const aliases = validateSources(sources);
  if (githubAuth && (!githubAuth.token || !aliases.some(alias => (sources[alias].provider ?? 'github') === 'github' && sources[alias].repository === githubAuth.repository))) throw new Error('Explicit GitHub authentication requires a matching repository and token.');
  const github = githubAdapter(githubAuth);
  const previous = readLock(plan.root, plan);
  const pins: Pins = Object.create(null);
  const locked = Object.hasOwn(plan.sources, lockFile);
  if (locked && !refresh && (Object.keys(previous).length !== aliases.length || aliases.some(alias => !matches(previous[alias], sources[alias])))) throw new Error('Sources changed. Review the configuration and acquire with --refresh.');
  for (const alias of aliases) {
    const { repository, ref, provider = 'github', paths } = sources[alias];
    const adapter = provider === 'github' ? github : options.adapters && Object.hasOwn(options.adapters, provider) && options.adapters[provider];
    if (!adapter) throw new Error('Missing trusted adapter for ' + provider);
    const old = previous[alias];
    let commit = !refresh && locked ? old.commit : ref;
    if (!locked || refresh) {
      try { commit = await adapter.resolve(repository, ref); }
      catch { throw new Error('Cannot resolve ' + alias + ' at ' + ref + '. Check access and revision.'); }
    }
    if (typeof commit !== 'string' || !commitId.test(commit) || (commitId.test(ref) && commit !== ref)) throw new Error('Expected immutable commit for ' + alias);
    const files: Pin['files'] = Object.create(null);
    pins[alias] = { provider, repository, ref, commit, files };
    for (const file of [...paths].sort()) {
      const target = cacheFile(alias, commit, file);
      const expected = old?.commit === commit && old.repository === repository && old.provider === provider ? old.files[file] : undefined;
      if (expected && verifyCache(plan, target, expected)) { files[file] = expected; continue; }
      let bytes: Uint8Array;
      try { bytes = await adapter.read(repository, commit, file); }
      catch { throw new Error('Cannot read ' + alias + '/' + file + ' at ' + commit + '. Check access, path and provider limits.'); }
      if (!(bytes instanceof Uint8Array) || bytes.length > 1024 * 1024) throw new Error('Expected at most 1 MiB of Markdown for ' + file);
      const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      if (content.includes('\0') || (githubAuth && content.includes(githubAuth.token))) throw new Error('Unsafe source content for ' + file);
      files[file] = sha256(content);
      if (expected && expected !== files[file]) throw new Error('Changed pinned source: ' + file);
      if (!verifyCache(plan, target, files[file])) plan.changes.push({ path: target, beforeHash: null, content });
    }
  }
  const content = serialize(pins);
  if (sha256(content) !== plan.sources[lockFile]) plan.changes.push({ path: lockFile, beforeHash: plan.sources[lockFile] ?? null, content });
  return plan;
};

interface Origin { alias: string; path: string }
export const sourceCache = (file: string) => /(^|[\\/])\.mdcomposer([\\/]|$)/i.test(file);

export const offlineSources = (plan: ComposePlan, sources: AcquisitionOptions['sources'] = {}) => {
  const origins = new Map<string, Origin>();
  let pins: Pins | undefined;
  const resolve = (alias: string, file: string): string => {
    if (!pins) {
      validateSources(sources);
      pins = readLock(plan.root, plan);
    }
    if (!Object.hasOwn(sources, alias) || !sources[alias].paths.includes(file)) throw new Error('Source path not configured: ' + alias + '/' + file);
    const pin = pins[alias];
    if (!matches(pin, sources[alias])) throw new Error('Missing or stale source lock for ' + alias + '. Run acquire.');
    const target = cacheFile(alias, pin.commit, file);
    if (!origins.has(target)) {
      if (!verifyCache(plan, target, pin.files[file])) throw new Error('Missing pinned source: ' + target + '. Run acquire.');
      origins.set(target, { alias, path: file });
    }
    return target;
  };
  const relative = (origin: Origin, file: string) => {
    if (/^[\\/]|[\\:]/.test(file)) throw new Error('Expected a repository-relative path: ' + file);
    return file ? path.posix.join(path.posix.dirname(origin.path), file) : origin.path;
  };
  const imported = (file: string, destination: string) => {
    const { pathname, fragment } = splitLink(destination);
    const origin = origins.get(file);
    const match = /^repo:([^/]+)\/(.+)$/.exec(pathname);
    if (!match && !origin) return;
    const alias = match ? match[1] : origin!.alias;
    const selected = match ? decodeURIComponent(match[2]) : relative(origin!, decodeURIComponent(pathname));
    return { file: resolve(alias, selected), fragment: decodePath(fragment) };
  };
  const links = (file: string, content: string, trace: SourceTrace) => {
    const origin = origins.get(file);
    if (!origin) return;
    const mapping: Record<string, string> = {};
    const links = sources[origin.alias].links ?? {};
    for (const link of extractMarkdownLinks(content)) {
      if (!link.destination || link.kind === 'reference') continue;
      trace.at(link.start, () => {
        if (externalLink(link.destination)) {
          if (!/^(https?:\/\/|mailto:)/i.test(link.destination)) throw new Error('Unsafe remote link');
          return;
        }
        const pathname = decodeURIComponent(splitLink(link.destination).pathname);
        const selected = relative(origin, pathname);
        if (Object.hasOwn(links, selected)) {
          const absolute = safePath(plan.root, links[selected]);
          if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) throw new Error('Missing mapped file: ' + links[selected]);
          plan.sources[links[selected]] = sha256(fs.readFileSync(absolute));
          mapping[path.resolve(plan.root, path.dirname(file), pathname || path.basename(file))] = absolute;
        } else resolve(origin.alias, selected);
      }, 'sources');
    }
    return mapping;
  };
  return {
    imported,
    links,
    owner: (file: string) => origins.get(file)?.alias,
    provenance: (file: string) => {
      const origin = origins.get(file);
      return origin ? 'repo:' + origin.alias + '/' + origin.path : file;
    },
  };
};
