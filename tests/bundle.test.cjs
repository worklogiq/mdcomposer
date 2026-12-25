const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { bundleDocuments, readBundle, planAcquisition, applyChanges } = require('../dist/index.cjs');
const cli = path.resolve(__dirname, '../dist/mdcomposer.cli.cjs');
const run = (cwd, ...args) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
const publicDoc = body => '<!-- mdcomposer:meta\naudience: public\nowner: editorial-only\n-->\n\n' + body;

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcomposer-bundle-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (name, value) => {
    const file = path.join(root, 'docs/public', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  };
  write('index.md', publicDoc('# Start\n\n[Topic](guides/topic.md#café-1)\n'));
  write('guides/topic.md', publicDoc('# Topic\n\n## Café\n\n<!-- @include(../detail.md) -->\n\n![Logo](../logo.png) ![View][sample]\n\n[sample]: ../view.png\n'));
  write('detail.md', publicDoc('## **Café**\n\nSee [site](https://example.com) and [home](index.md).\n'));
  const variants = {};
  for (const key of ['mobile-dark', 'mobile-light', 'desktop-dark', 'desktop-light']) {
    variants[key] = 'images/' + key + '.png';
    write(variants[key], Buffer.from([255, key.length, 0]));
  }
  write('view.png', Buffer.from([0, 255, 254]));
  write('logo.png', Buffer.from([254, 0, 199]));
  write('private.md', '# Never publish');
  write('notes.txt', 'not approved');
  const config = {
    product: 'Atlas', version: '1.0', revision: 'abc123', documents: ['index.md', 'guides/topic.md', 'detail.md'],
    assets: [{ id: 'logo', path: 'logo.png' }, { id: 'view', path: 'view.png', variants }],
    contexts: { account: 'guides/topic.md#caf%C3%A9-1' }
  };
  return { root, config, write, build: (options = {}) => bundleDocuments({ root, config, outputDir: 'out', ...options }) };
}

test('bundle previews, composes, verifies and supports an independent offline reader after relocation', t => {
  const { root, config, build } = fixture(t);
  fs.writeFileSync(path.join(root, 'public.json'), JSON.stringify(config));
  const args = [cli, 'bundle', '--root', '.', '--out', 'out', '--config', 'public.json', '--json'];
  const preview = run(root, ...args, '--dry-run');
  assert.equal(preview.status, 0, preview.stdout);
  assert.equal(fs.existsSync(path.join(root, 'out')), false);
  const result = run(root, ...args);
  assert.equal(result.status, 0, result.stdout);
  const { manifest, changed } = build();
  assert.deepEqual(manifest, JSON.parse(preview.stdout).manifest);
  assert.deepEqual(changed, []);
  assert.deepEqual(manifest, build({outputDir:'copy'}).manifest);
  assert.equal(manifest.navigation.find(n => n.id === 'guides/topic.md').parent, 'guides/index.md');
  assert.equal(manifest.assets[1].variants['mobile-dark'].path, 'images/mobile-dark.png');
  assert.match(fs.readFileSync(path.join(root, 'docs/public/guides/topic.md'), 'utf8'), /@include/);
  const offline = path.join(root, 'moved');
  fs.renameSync(path.join(root, 'out'), offline);
  fs.rmSync(path.join(root, 'docs'), { recursive: true });
  const { files } = readBundle(offline);
  assert.deepEqual(files.get('view.png'), Buffer.from([0,255,254]));
  for (const name of ['private.md', 'notes.txt']) assert.ok(!files.has(name));
  const article = files.get('guides/topic.md').toString();
  assert.match(article, /https:\/\/example.com/);
  assert.match(article, /\[home\]\(\.\.\/index\.md\)/);
  assert.doesNotMatch(article, /editorial-only|mdcomposer:include|@include/);
  assert.equal(run(offline, cli, 'verify-bundle', '--root', '.').status, 0);
  fs.copyFileSync(path.join(__dirname, 'bundle-reader.fixture.cjs'), path.join(root, 'reader.cjs'));
  const reader = () => run(offline, '../reader.cjs', 'guides/topic.md');
  const page = JSON.parse(reader().stdout);
  assert.equal(page.title, 'Topic');
  assert.deepEqual(page.headings.map(item => item.slug), ['topic', 'café', 'café-1']);
  assert.ok(page.topics.includes('Start'));
  fs.writeFileSync(path.join(offline, 'view.png'), 'tampered');
  assert.throws(() => readBundle(offline), /mismatch/);
  assert.match(reader().stderr, /Bad digest/);
  fs.writeFileSync(path.join(offline, 'manifest.json'), JSON.stringify({ ...manifest, schemaVersion: 2 }));
  assert.throws(() => readBundle(offline), /Unsupported/);
  assert.match(reader().stderr, /Incompatible/);
});

test('navigation order does not change IDs, immutable output allows rollback', t => {
  const { config, root, build } = fixture(t);
  const old = build().manifest;
  config.documents.reverse();
  config.version = '1.1';
  assert.throws(() => build(), /conflict/);
  const next = build({outputDir: 'next'}).manifest;
  assert.notDeepEqual(next.navigation, old.navigation);
  for (const doc of old.documents) assert.deepEqual(next.documents.find(other => doc.id === other.id), doc);
  assert.deepEqual(readBundle(path.join(root, 'out')).manifest, old);
  fs.writeFileSync(path.join(root, 'next', 'extra.txt'), 'private');
  assert.throws(() => readBundle(path.join(root, 'next')), /Unexpected/);
  assert.throws(() => build({outputDir: 'next'}), /Unexpected/);
});

test('bundle refuses scope violations and broken mappings before output', t => {
  const { config, root, write, build } = fixture(t);
  const fail = (overrides, reason) => {
    assert.throws(() => build({ config: { ...config, ...overrides } }), reason);
    assert.equal(fs.existsSync(path.join(root, 'out')), false);
  };
  fail({ documents: [] }, /Select/);
  fail({ documents: ['index.md','guides/topic.md'] }, /Unselected/);
  fail({ documents: [...config.documents, 'private.md'] }, /public audience/);
  write('private.md', '# Private\n\n~~~md\n## Status\n- audience: public\n~~~\n');
  fail({ documents: [...config.documents, 'private.md'] }, /public audience/);
  fail({ documents: [...config.documents, '../internal.md'] }, /Unsafe/);
  fail({ assets: [] }, /undeclared/);
  fail({ assets: [{id:'hidden',path:'private.md'}] }, /Markdown as an asset/);
  fail({ assets: [{id:'x',path:'logo.png',variants:{mobile:'private.MARKDOWN'}}] }, /Markdown as an asset/);
  fail({ documents: ['index.md','guides/topic.md'], assets: [{id:'hidden',path:'detail.md'}] }, /Unselected/);
  fail({ assets: [{id:'x',path:'logo.png',variants:{mobile:'missing.png'}}] }, /Missing declared/);
  fail({ contexts: { bad: 'guides/topic.md#gone' } }, /heading/);
  fail({ contexts: { hidden: 'private.md' } }, /undeclared/);
  write('guides.md', publicDoc('# Guides'));
  fail({ documents: [...config.documents, 'guides.md'], contexts: { ambiguous: 'guides' } }, /Ambiguous/);
  assert.throws(() => build({outputDir:'docs/public/out'}), /overlap/);
  write('index.md', publicDoc('# Start\n\n<!-- @include(../internal.md) -->\n'));
  fail({}, /leaves repository root/);
  write('index.md', publicDoc('# Start\n\n[unsafe](javascript:alert)\n'));
  fail({}, /Unsafe/);
  fs.writeFileSync(path.join(root,'bad.json'), JSON.stringify(config));
  const failed = run(root, cli, 'bundle', '--root', '.', '--config', 'bad.json', '--out', 'out', '--json');
  assert.equal(failed.status, 1);
  assert.match(JSON.parse(failed.stdout).diagnostics[0].message, /index.md:\d+:\d+/);
  assert.ok(!fs.existsSync(path.join(root, 'out')));
});

test('published excerpts and optional page outlines share final heading IDs and preserve literal comments', t => {
  const { root, write, build, config } = fixture(t);
  config.toc = true;
  write('detail.md', publicDoc('# Source\n\nOutside.\n\n<!-- @excerpt(sample) -->\n\n## **Café**\n\n[Logo][image]\n\n<!-- @endexcerpt -->\n\n[image]: logo.png\n'));
  write('guides/topic.md', '---\naudience: public\nowner: hidden-owner\n---\n\n# Topic 🍏\n\n## Café\n\n<!-- @embed(../detail.md#excerpt:sample) -->\n\nText <!-- @excerpt(literal) --> example.\n\nText <!-- mdcomposer:toc:start --> example.\n\n~~~md\n<!-- @embed(example.md) -->\n~~~\n');
  const { manifest } = build();
  const { files } = readBundle(path.join(root, 'out'));
  const topic = manifest.documents.find(doc => doc.path === 'guides/topic.md');
  const contents = files.get(topic.path).toString();
  assert.deepEqual(topic.headings.map(heading => heading.slug), ['topic-', 'café', 'café-1']);
  const { start, end } = topic.toc;
  assert.match(contents.slice(start, end), /^<!-- mdcomposer:toc:start -->[\s\S]*\(#caf%C3%A9-1\)[\s\S]*<!-- mdcomposer:toc:end -->$/);
  assert.match(contents, /\[image\]: \.\.\/logo\.png/);
  assert.match(contents, /Text <!-- @excerpt\(literal\) --> example/);
  assert.match(contents, /Text <!-- mdcomposer:toc:start --> example/);
  assert.match(contents, /@embed\(example\.md\)/);
  assert.doesNotMatch(contents, /Outside|hidden-owner|@embed\(\.\.|mdcomposer:embed|@excerpt\(sample/);
  assert.doesNotMatch(files.get('detail.md').toString(), /@excerpt|@endexcerpt/);
  const reader = run(path.join(root, 'out'), path.join(__dirname, 'bundle-reader.fixture.cjs'), topic.path);
  assert.equal(JSON.parse(reader.stdout).body, contents.slice(0, start) + contents.slice(end));
  assert.deepEqual(build().changed, []);
});

test('publish a pinned named passage offline without disclosing unselected text, lock or cache', async t => {
  const { root, write, config, build } = fixture(t);
  const up = { repository: 'org/docs', provider: 'fixture', ref: 'branch:main', paths: ['docs/a.md'], links: { 'docs/image.png': 'logo.png' } };
  config.sources = { up };
  write('detail.md', publicDoc('<!-- @embed(repo:up/docs/a.md#excerpt:setup) -->\n'));
  const cacheRoot = path.join(root, 'docs/public');
  const fixtureAdapter = {
    async resolve() { return 'a'.repeat(40); },
    async read() { return Buffer.from(publicDoc('Unselected.\n\n<!-- @excerpt(setup) -->\n## Café\n\n![Logo](image.png)\n<!-- @endexcerpt -->\n')); }
  };
  applyChanges(await planAcquisition({ root: cacheRoot, sources: config.sources, adapters: { fixture: fixtureAdapter } }));
  assert.throws(() => build(), /publish: true/);
  up.publish = true;
  const { manifest } = build();
  const { files } = readBundle(path.join(root, 'out'));
  assert.equal(manifest.documents.find(doc => doc.path === 'guides/topic.md').headings.at(-1).slug, 'café-1');
  assert.match(files.get('detail.md').toString(), /!\[Logo\]\(\.\/logo.png\)/);
  assert.doesNotMatch([...files.values()].join(''), /Unselected|repo:up|\.mdcomposer|org\/docs/);
  assert.ok(![...files.keys()].some(file => file.startsWith('.mdcomposer/')));
  assert.deepEqual(build().changed, []);
  write('.mdcomposer/sources/up/' + 'a'.repeat(40) + '/docs/a.md', 'different');
  assert.throws(() => build({outputDir: 'next'}), /integrity/);
  assert.equal(fs.existsSync(path.join(root, 'next')), false);
});
