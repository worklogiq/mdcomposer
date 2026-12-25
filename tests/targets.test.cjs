const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const api = require('../dist/index.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcomposer-target-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'public');
  for (const dir of ['empty', '.mdcomposer', 'topic']) fs.mkdirSync(path.join(source, dir), { recursive: true });
  const doc = text => '---\naudience: public\n---\n' + text;
  const write = (name, text) => fs.writeFileSync(path.join(source, name), text);
  write('topic/index.md', doc('# Topic'));
  const config = { source: 'public', product: 'Test', version: '1', revision: 'abc', documents: ['index.md', 'topic/index.md'] };
  const options = { root: source, inputs: ['index.md'] };
  const build = () => api.bundleDocuments({ root, outputDir: 'out', config });
  const transform = dryRun => api.transformBundle({ root, inputDir: 'out', outputDir: 'web', dryRun, config: { kind: 'static', base: '/docs/' } });
  return { root, options, config, write, page: text => write('index.md', doc('# Home\n\n' + text)), build, transform };
}

test('image uses cannot inherit permission from an ordinary link to the same document', t => {
  const { root, options, page, build } = fixture(t);
  const shared = '[Link][x] ![Image][x]\n\n[x]: topic/';
  assert.deepEqual(api.extractMarkdownLinks(shared).filter(link => link.kind === 'reference').map(link => link.referenceKind), ['link', 'image']);
  for (const [text, expected] of [
    [shared, /Image must target an asset/],
    ['![x][]\n\n[x]: topic/index.md', /Image must target an asset/],
    ['![x]\n\n[x]: topic/index', /Image must target an asset/],
    ['![Self](#home)', /Image must target an asset/],
    ['![Folder](empty/)', /Image must target an asset/],
    ['[Cache](.%6Ddcomposer/)', /source cache/],
    ['[Empty]()', /nonempty destination/],
    ['[Folder](empty/#topic)', /directory without/],
  ]) {
    page(text);
    const plan = api.planCompose({ ...options, operations: ['include'] });
    for (const result of [api.lintDocuments(options), plan]) assert.match(JSON.stringify(result.diagnostics), expected, text);
    assert.throws(() => api.applyChanges(plan), /errors/);
    assert.throws(build, expected);
    assert.equal(fs.existsSync(path.join(root, 'out')), false);
  }
  page(shared);
  const cli = spawnSync(process.execPath, [path.resolve(__dirname, '../dist/mdcomposer.cli.cjs'), 'lint', '--root', options.root,
    '--input', 'index.md', '--json'], { encoding: 'utf8' });
  assert.equal(cli.status, 1);
  assert.match(cli.stdout, /Image must target an asset/);
});

test('ordinary directories work locally while portable links need a declared destination', t => {
  const { options, page, build, write } = fixture(t);
  page('[Here](empty/)');
  assert.ok(api.lintDocuments(options).ok);
  assert.throws(build, /undeclared/);
  write('empty/README.md', '# Internal');
  assert.match(JSON.stringify(api.lintDocuments(options)), /internal document/);
  write('unknown.png', 'bytes');
  page('![Unknown](unknown.png)');
  assert.ok(api.lintDocuments(options).ok);
  assert.throws(build, /undeclared/);
});

test('explicit directory destinations never resolve to files during lookup or relocation', t => {
  const { options, page, write, build } = fixture(t);
  write('logo.png', 'image');
  write('guide.md', '---\naudience: public\n---\n# Guide');
  for (const link of ['[Doc](guide/)', '[Doc](guide.md/)', '![Bad](logo.png%2F)']) {
    page(link);
    assert.match(JSON.stringify(api.lintDocuments(options).diagnostics), /Expected a directory/);
    assert.throws(build, /Expected a directory/);
    page('<!-- @include(part.md) -->');
    write('part.md', '---\naudience: public\n---\n' + link);
    const plan = api.planCompose({ ...options, operations: ['include'], outputDir: 'stage' });
    assert.match(JSON.stringify(plan.diagnostics), /Expected a directory/);
  }
});

test('declared assets and variants support image references, ordinary attachments and external URLs', t => {
  const { root, options, config, write, page, build, transform } = fixture(t);
  config.assets = [{ id: 'picture', path: 'logo.png', variants: { dark: 'night.png' } }, { id: 'guide', path: 'guide.pdf' }];
  for (const asset of ['logo.png', 'night.png', 'guide.pdf']) write(asset, 'bytes');
  page('[Topic](topic/#topic) ![Logo](logo.png) [Dark][a] ![Dark][a] [PDF](guide.pdf#page) ![Web](https://example.org/a.png)\n\n[a]: night.png');
  assert.ok(api.lintDocuments(options).ok);
  build();
  assert.deepEqual(transform(true).rewrites, transform(false).rewrites);
  const text = fs.readFileSync(path.join(root, 'web/index.md'), 'utf8');
  assert.ok(text.includes('[Topic](/docs/topic/#topic) ![Logo](/docs/logo.png) [Dark][a] ![Dark][a] [PDF](/docs/guide.pdf#page) ![Web](https://example.org/a.png)'), text);
  assert.ok(text.includes('[a]: /docs/night.png'));
});

test('verification and preview refuse invalid destinations even with matching file hashes', t => {
  const { root, config, write, page, build, transform } = fixture(t);
  config.assets = [{ id: 'logo', path: 'logo.png' }];
  write('logo.png', 'bytes');
  page('Placeholder');
  const { manifest } = build();
  const out = path.join(root, 'out');
  const original = fs.readFileSync(path.join(out, 'index.md'), 'utf8');
  for (const [body, expected] of [
    ['![Image][x]\n\n[x]: topic/index.md\n[x]: logo.png', /Image must target an asset/],
    ['![Image][x]\n\n[x]: topic/index.md', /Image must target an asset/],
    ['[Empty]()', /nonempty destination/],
    ['[Cache](.mdcomposer/)', /source cache/],
    ['[Folder](empty/)', /undeclared/],
  ]) {
    const text = original.replace('Placeholder', body);
    fs.writeFileSync(path.join(out, 'index.md'), text);
    manifest.documents.find(item => item.path === 'index.md').sha256 = api.sha256(text);
    fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest));
    assert.throws(() => api.readBundle(out), expected);
    for (const preview of [true, false]) assert.throws(() => transform(preview), expected);
    assert.equal(fs.existsSync(path.join(root, 'web')), false);
  }
});
