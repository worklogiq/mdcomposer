import fs from 'node:fs';
import path from 'node:path';
import { safePath, safeRoot } from './filesystem.util.js';

export const portablePath = (file: string): string => {
  if (typeof file !== 'string' || file.normalize() !== file || file.split('/').some(part =>
    !part || /^[. ]|[. ]$|[\x00-\x1f\\:*?"<>|#%]/.test(part) ||
    /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part))) throw new Error('Unsafe portable path: ' + file);
  return file;
};

export const checkInventory = (paths: string[]): void => {
  const names = new Map<string, string>();
  const files = new Set<string>();
  for (const file of paths) {
    const segments = portablePath(file).split('/');
    for (let index = 1; index <= segments.length; ++index) {
      const name = segments.slice(0, index).join('/');
      const key = name.toLowerCase();
      if (files.has(key) || (names.has(key) && (names.get(key) !== name || index === segments.length))) {
        throw new Error('Duplicate or colliding portable path: ' + file);
      }
      names.set(key, name);
      if (index === segments.length) files.add(key);
    }
  }
};

export const checkDirectory = (root: string, paths: Set<string>): void => {
  const directories = new Set<string>();
  for (const file of paths) {
    for (let name = path.posix.dirname(file); name !== '.'; name = path.posix.dirname(name)) directories.add(name);
  }
  const scan = (directory: string) => {
    for (const entry of fs.readdirSync(safePath(root, directory), { withFileTypes: true })) {
      const file = path.posix.join(directory, entry.name);
      if (entry.isDirectory() && directories.has(file)) scan(file);
      else if (!entry.isFile() || !paths.has(file)) throw new Error('Unexpected distribution entry: ' + file);
    }
  };
  scan('.');
};

// An existing release is immutable. Only an empty directory or a byte-identical release can be reused.
export const writeDistribution = (root: string, outputDir: string, files: Map<string, Buffer>, dryRun = false): string[] => {
  const output = safePath(safeRoot(root), outputDir);
  const paths = [...files.keys()];
  checkInventory(paths);
  if (fs.existsSync(output)) {
    safeRoot(output);
    checkDirectory(output, new Set(paths));
    if (fs.readdirSync(output).length) {
      for (const [name, bytes] of files) {
        const file = safePath(output, name);
        if (!fs.existsSync(file) || !fs.readFileSync(file).equals(bytes)) throw new Error('Distribution conflict: ' + name);
      }
      return [];
    }
  }
  for (const file of paths) safePath(output, file);
  if (!dryRun) {
    for (const [name, bytes] of files) {
      const file = safePath(output, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes, { flag: 'wx' });
    }
  }
  return paths;
};
