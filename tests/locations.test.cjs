const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');
const api = require('../dist/index.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcomposer-locations-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (name, content) => {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), content);
  };
  const run = (...args) => spawnSync(process.execPath, [path.resolve(__dirname, '../dist/mdcomposer.cli.cjs'), ...args, '--root', root], { encoding: 'utf8' });
  return { root, write, run };
}
const at = (path, line, column = 1) => ({ path, line, column });
const position = ({ path, line, column }) => at(path, line, column);

test('nested directives retain the authored import chain through excerpt, section and whole-file selection', t => {
  const { root, write, run } = fixture(t);
  write('host.md', '# Page\r\n\r\n<!-- @embed(sub/a.md#excerpt:part) -->\r\n');
  write('sub/a.md', '---\ntitle: A\n---\n# A\n\n<!-- @excerpt(part) -->\n\n<!-- @embed(b.md#detail) -->\n\n<!-- @endexcerpt -->\n');
  write('sub/b.md', '# B\n\n<!-- @excerpt(ignored) -->\n## Detail\n\n<!-- @include(c.md) -->\n<!-- @endexcerpt -->\n');
  const chain = [at('host.md', 3), at('sub/a.md', 8), at('sub/b.md', 6)];
  for (const directive of ['@embed(a.md#absent)', '@include(missing.md)', '@include(../../outside.md)', '@embed(a.md#excerpt:missing)']) {
    write('sub/c.md', '\n\n# C\n\n<!-- ' + directive + ' -->\n');
    const plan = api.planCompose({ root, inputs: ['host.md'] });
    const [diagnostic] = plan.diagnostics;
    assert.deepEqual(position(diagnostic), at('sub/c.md', 5));
    assert.deepEqual(diagnostic.inclusionChain, chain);
    assert.throws(() => api.applyChanges(plan), /errors/);
  }
  const result = run('compose', '--input', 'host.md');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /sub\/c.md:5:1[\s\S]*included from host.md:3:1/);
  const json = run('compose', '--input', 'host.md', '--json');
  assert.deepEqual(JSON.parse(json.stdout).diagnostics[0].inclusionChain, chain);
});

test('relocation and rebasing preserve original columns, carried definitions and authored text after an import', t => {
  const { root, write } = fixture(t);
  write('host.md', '# Host\r\n\r\n<!-- @embed(sub/a.md#part) -->\r\n\r\nAfter [bad](lost.md)\r\n');
  write('sub/a.md', '# A\n\n## Part\n\n[ok](a.md) [bad](absent.md)\n\n[ref][r]\n\n## Next\n\n[r]: gone.md\n');
  const plan = api.planCompose({ root, inputs: ['host.md'], outputDir: 'stage', operations: ['embed', 'metadata', 'index'], config: { toc: true } });
  for (const expected of [at('sub/a.md', 5, 12), at('sub/a.md', 11), at('host.md', 5, 7)]) {
    const matches = plan.diagnostics.filter(d => d.line === expected.line && d.path === expected.path && d.column === expected.column);
    assert.equal(matches.length, 2, JSON.stringify(plan.diagnostics));
    for (const match of matches) assert.deepEqual(match.inclusionChain, expected.path === 'host.md' ? undefined : [at('host.md', 3)]);
  }
});

test('remote excerpt refusals identify the pinned logical source', async t => {
  const { root, write } = fixture(t);
  const sources = { up: { provider: 'fixture', repository: 'org/docs', ref: 'branch:main', paths: ['a.md'] } };
  const fixtureAdapter = {
    async resolve() { return 'a'.repeat(40); },
    async read() { return Buffer.from('# A\n\n<!-- @excerpt(part) -->\n\nText [bad](undeclared.md)\n<!-- @endexcerpt -->'); }
  };
  api.applyChanges(await api.planAcquisition({ root, sources, adapters: { fixture: fixtureAdapter } }));
  write('host.md', '# Host\n\n<!-- @embed(repo:up/a.md#excerpt:part) -->\n');
  const { diagnostics } = api.planCompose({ root, inputs: ['host.md'], config: { sources } });
  assert.deepEqual(position(diagnostics[0]), at('repo:up/a.md', 5, 6));
  assert.deepEqual(diagnostics[0].inclusionChain, [at('host.md', 3)]);
});

test('transform refusal coordinates reference the verified input Markdown in the API and JSON CLI', t => {
  const { root, write, run } = fixture(t);
  write('docs/public/index.md', '---\naudience: public\n---\n# Page\n\nSee ![Logo](logo.png)\n');
  write('docs/public/logo.png', 'image');
  api.bundleDocuments({ root, outputDir: 'portable', config: { product: 'Example', version: '1', revision: 'abc', documents: ['index.md'], assets: [{ id: 'logo', path: 'logo.png' }] } });
  const config = { kind: 'map', routes: { 'index.md': '/home', 'logo.png': null } };
  write('site.json', JSON.stringify(config));
  const expected = at('index.md', 3, 5);
  assert.equal(fs.readFileSync(path.join(root, 'portable/index.md'), 'utf8').split('\n')[2], 'See ![Logo](logo.png)');
  assert.throws(() => api.transformBundle({ root, inputDir: 'portable', outputDir: 'web', config }), error => {
    assert.deepEqual(error.location, expected);
    return true;
  });
  const result = run('transform', '--input', 'portable', '--config', 'site.json', '--out', 'web', '--json');
  assert.equal(result.status, 1);
  assert.deepEqual(position(JSON.parse(result.stdout).diagnostics[0]), expected);
  assert.equal(fs.existsSync(path.join(root, 'web')), false);
});

test('bundle composition forwards structured errors with the original authored import site', t => {
  const { root, write, run } = fixture(t);
  write('docs/public/index.md', '---\naudience: public\n---\n# Page\n\n<!-- @include(sub.md) -->\n');
  write('docs/public/sub.md', '---\naudience: public\n---\n# Sub\n\n<!-- @include(missing.md) -->\n');
  const config = { product: 'Example', version: '1', revision: 'abc', documents: ['index.md'] };
  write('bundle.json', JSON.stringify(config));
  const human = run('bundle', '--config', 'bundle.json', '--out', 'portable');
  assert.equal(human.status, 1);
  assert.match(human.stderr, /sub\.md:6:1[\s\S]*included from index\.md:6:1/);
  const result = run('bundle', '--config', 'bundle.json', '--out', 'portable', '--json');
  assert.equal(result.status, 1);
  const [diagnostic] = JSON.parse(result.stdout).diagnostics;
  assert.deepEqual(position(diagnostic), at('sub.md', 6));
  assert.deepEqual(diagnostic.inclusionChain, [at('index.md', 6)]);
  assert.throws(() => api.bundleDocuments({ root, outputDir: 'portable', config }), error => {
    assert.deepEqual(error.diagnostics[0], diagnostic);
    return true;
  });
});

test('reuse and refresh preserve separate source ranges and the current caller of each passage', t => {
  const { root, write } = fixture(t);
  write('host.md', '# Page\n\n<!-- @embed(sub.md#one) -->\n\n<!-- @embed(sub.md#two) -->\n');
  const body = '# One\n\nBody\n\n# Two\n\nBody\n';
  write('sub.md', body);
  const options = { root, inputs: ['host.md'], operations: ['embed'] };
  api.applyChanges(api.planCompose(options));
  const caller = fs.readFileSync(path.join(root, 'host.md'), 'utf8').split('\n').findIndex(line => line.includes('#two')) + 1;
  write('sub.md', body.replaceAll('Body', '\u{1F680} [bad](missing.md)'));
  const { diagnostics } = api.planCompose(options);
  assert.deepEqual(diagnostics.map(position), [at('sub.md', 3, 4), at('sub.md', 7, 4)]);
  assert.deepEqual(diagnostics.map(d => d.inclusionChain), [[at('host.md', 3)], [at('host.md', caller)]]);
});
