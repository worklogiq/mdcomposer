import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const notices = [];
const common = { absWorkingDir: root, bundle: true, platform: 'node', target: 'node20.19', legalComments: 'external', metafile: true };
const results = await Promise.all([
  build({ ...common, entryPoints: ['src/index.ts'], format: 'esm', outfile: 'dist/index.js', banner: {js:'import { createRequire as mdcomposerCreateRequire } from "node:module"; const require = mdcomposerCreateRequire(typeof __filename === "string" ? __filename : import.meta.url);'} }),
  build({ ...common, entryPoints: ['src/index.ts'], format: 'cjs', outfile: 'dist/index.cjs' }),
  build({ ...common, entryPoints: ['src/mdcomposer.cli.ts'], format: 'cjs', outfile: 'dist/mdcomposer.cli.cjs' }),
]);
// Include attribution for the actual runtime closure, independent of other installed tools.
const packages = new Set();
for (const result of results) {
  for (const input of Object.keys(result.metafile.inputs)) {
    if (!input.startsWith('node_modules/')) continue;
    const parts = input.slice(input.lastIndexOf('node_modules/') + 'node_modules/'.length).split('/');
    const name = parts.slice(0, parts[0].startsWith('@') ? 2 : 1).join('/');
    packages.add(path.join(root, input.slice(0, input.lastIndexOf('node_modules/')),'node_modules',name));
  }
}
for (const directory of [...packages].sort()) {
  const manifest = path.join(directory, 'package.json');
  const before = notices.length;
  const metadata = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  for (const filename of fs.readdirSync(directory).filter(name => /^(?:licen[sc]e|copying)(?:\.|$)/i.test(name))) {
    const file = path.join(directory, filename);
    if (fs.statSync(file).isFile()) notices.push(`${metadata.name}@${metadata.version}\n${fs.readFileSync(file,'utf8').trim()}\n`);
  }
  if (before === notices.length) throw new Error("Missing license for " + metadata.name);
}
fs.writeFileSync(path.join(root,'dist/THIRD-PARTY-NOTICES.txt'),notices.join('\n--------------------\n\n'));
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '--emitDeclarationOnly'], { cwd: root, stdio: 'inherit' });
// Keep the full CommonJS declaration graph in the same module mode.
for (const name of fs.readdirSync(path.join(root, 'src')).filter(name => name.endsWith('.ts'))) {
  const filename = name.replace(/\.ts$/, '.d.ts');
  const source = path.join(root, 'dist', filename);
  const declarations = fs.readFileSync(source, 'utf8').replace(/((?:from |import\()['"]\.\/[^'"]+)\.js(['"])/g, '$1.cjs$2');
  fs.writeFileSync(source.replace(/\.d\.ts$/, '.d.cts'), declarations);
}
