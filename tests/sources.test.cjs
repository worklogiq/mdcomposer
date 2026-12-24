const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');
const { planAcquisition, applyChanges, planCompose, lintDocuments } = require('../dist/index.cjs');
const cli = path.resolve(__dirname, '../dist/mdcomposer.cli.cjs');
const temporary = t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcomposer-source-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
};
const write = (root, file, content) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
};
const read = (root, file) => fs.readFileSync(path.join(root, file), 'utf8');
const first = '1'.repeat(40);
const second = '2'.repeat(40);
const lock = '.mdcomposer/sources.lock.json';
const cache = '.mdcomposer/sources/up/' + first + '/';
const source = { provider: 'fixture', repository: 'org/docs', ref: 'branch:main', paths: ['docs/a.md'] };
const options = (root, sources, fixture) => ({ root, sources, adapters: { fixture } });

test('named remote passage is available offline in the CLI and planner', async t => {
  const root = temporary(t);
  const sources = { up: source };
  applyChanges(await planAcquisition(options(root, sources, {
    async resolve() { return first; },
    async read() { return Buffer.from('Outside\n\n<!-- @excerpt(part) -->\n## Renamed\nInside\n<!-- @endexcerpt -->\n'); }
  })));
  write(root, 'sources.json', JSON.stringify({sources}));
  write(root, 'page.md', '# Page\n\n<!-- @embed(repo:up/docs/a.md#excerpt:part) -->\n');
  const opts = { root, config: {sources}, inputs: ['page.md'], operations: ['embed'] };
  const preview = planCompose(opts);
  assert.deepEqual(preview.diagnostics, []);
  const result = spawnSync(process.execPath, [cli,'embed','--root',root,'--config','sources.json','--input','page.md'], {encoding:'utf8'});
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const page = read(root, 'page.md');
  assert.equal(page, preview.changes[0].content);
  assert.match(page,/## Renamed\nInside/);
  assert.doesNotMatch(page,/Outside|@endexcerpt/);
  assert.deepEqual(planCompose(opts).changes, []);
});

test('separate producer, reproducible offline composition, refresh, stale preflight and relocation', async t => {
  const producer = temporary(t);
  const root = temporary(t);
  const sources = { up: { ...source, paths: ['docs/a.md', 'shared.md'], links: { 'pic.png': 'local.png' } } };
  const authored = '# Page\n\n<!-- @embed(repo:up/docs/a.md#part) -->\n';
  write(root, 'page.md', authored);
  write(root, 'local.png', 'local-image');
  write(producer, 'docs/a.md', '# Heading\n\n## Part\n\n<!-- @include(../shared.md) -->\n\n## Other\nExcluded');
  write(producer, 'shared.md', '# Nested\n\n[See][p]\n\n![Photo](pic.png)\n\n[p]: docs/a.md#part\n');
  let current = first;
  const calls = [];
  const fixture = {
    async resolve(repository, ref) { calls.push([repository, ref]); return current; },
    async read(repository, commit, file) { calls.push([repository, commit, file]); return fs.readFileSync(path.join(producer, file)); },
  };
  const opts = options(root, sources, fixture);
  const acquisition = await planAcquisition(opts);
  assert.equal(fs.existsSync(path.join(root, '.mdcomposer')), false);
  assert.deepEqual(calls, [['org/docs','branch:main'], ['org/docs',first,'docs/a.md'], ['org/docs',first,'shared.md']]);
  applyChanges(acquisition);
  const compose = { root, config: { sources }, operations: ['include', 'embed'] };
  const plan = planCompose(compose);
  assert.deepEqual(plan.diagnostics, []);
  assert.deepEqual(plan.changes.map(c => c.path), ['page.md']);
  const output = plan.changes[0].content;
  assert.match(output, /## Part\n\n# Nested/);
  assert.ok(output.includes('[p]: .mdcomposer/sources/up/' + first + '/docs/a.md#part'));
  assert.ok(output.includes('![Photo](./local.png)'));
  assert.doesNotMatch(output, /Excluded/);
  assert.ok(plan.sources[lock] && plan.sources[cache+'shared.md'] && plan.sources['local.png']);
  current = second;
  write(producer, 'shared.md', 'Updated.');
  assert.deepEqual((await planAcquisition(opts)).changes, []);
  assert.equal(calls.length, 3);
  const copy = temporary(t);
  fs.cpSync(root, copy, { recursive: true });
  assert.deepEqual(planCompose({ ...compose, root: copy }).changes, plan.changes);
  applyChanges(plan);
  assert.deepEqual(planCompose(compose).changes, []);
  assert.equal(lintDocuments(compose).ok, true);
  const refresh = await planAcquisition({ ...opts, refresh: true });
  write(root, lock, read(root, lock) + ' ');
  assert.throws(() => applyChanges(refresh), /Stale/);
  assert.equal(fs.existsSync(path.join(root, '.mdcomposer/sources/up', second)), false);
  write(root, lock, read(copy, lock));
  applyChanges(refresh);
  const updated = planCompose(compose);
  assert.match(updated.changes[0].content, /Updated/);
  const cached = cache.replace(first, second) + 'shared.md';
  write(root, cached, 'Tampered.');
  assert.throws(() => applyChanges(updated), /Stale/);
  assert.match(planCompose(compose).diagnostics[0].message, /integrity/);
  await assert.rejects(planAcquisition(opts), /integrity/);
  assert.equal(read(root, 'page.md'), output);
});

test('refuse undeclared paths, cycles, missing sections, private text and unsafe links before writing', async t => {
  const root = temporary(t);
  const sources = { up: source, other: { ...source, repository: 'org/other', ref: 'tag:v1' } };
  const authored = '# Consumer\n\n<!-- @include(repo:up/docs/a.md) -->';
  write(root, 'page.md', authored);
  write(root, 'secret.md', 'private consumer text');
  const compose = { root, inputs: ['page.md'], config: { sources }, operations: ['include', 'embed'] };
  const refuse = expected => {
    const plan = planCompose(compose);
    assert.match(plan.diagnostics[0].message, expected);
    assert.throws(() => applyChanges(plan), /errors/);
  };
  refuse(/lock/);
  assert.equal(planCompose(compose).diagnostics[0].line, 3);
  let revision = 0;
  for (const [text, expected] of [
    ['<!-- @include(repo:other/docs/a.md) -->', /cycle/],
    ['<!-- @include(../../../../../../secret.md) -->', /not configured/],
    ['<!-- @include(repo:unknown/a.md) -->', /not configured/],
    ['[link](../../../../../secret.md)', /not configured/],
    ['![x](%2Fsecret.md)', /relative path/],
    ['[a](javascript:alert)', /Unsafe remote link/],
    ['<!-- @embed(./a.md#part) -->', /cycle/],
  ]) {
    const fixture = {
      async resolve() { return String(++revision).padStart(40, '0'); },
      async read(repository) { return Buffer.from(repository === 'org/docs' ? text : '<!-- @include(repo:up/docs/a.md) -->'); },
    };
    applyChanges(await planAcquisition({ ...options(root, sources, fixture), refresh: true }));
    refuse(expected);
    assert.equal(read(root, 'page.md'), authored);
  }
  write(root, 'page.md', '<!-- @embed(repo:up/docs/a.md#missing) -->');
  refuse(/Missing heading/);
  write(root, 'page.md', '---\naudience: public\n---\n' + authored);
  refuse(/public remote metadata/);
  write(root, 'page.md', '<!-- @include(./' + cache + 'docs/a.md) -->');
  refuse(/repo:alias/);
});

test('validate configuration before provider access and suppress secrets on failed retrieval', async t => {
  const root = temporary(t);
  let calls = 0;
  const fixture = { async resolve() { ++calls; return first; }, async read() { throw Error('secret credential'); } };
  for (const bad of [{ repository: 'org/../other' }, { paths: ['../docs/a.md'] }, { paths: ['Doc.md','doc.md'] }, { ref: 'main' }, { paths: ['con.md'] }, { links: { 'img.png': '../secret' } }]) {
    await assert.rejects(planAcquisition(options(root, { up: { ...source, ...bad } }, fixture)));
  }
  assert.equal(calls, 0);
  await assert.rejects(planAcquisition(options(root, { up: source }, fixture)), error => /Cannot read/.test(error.message) && !/secret/.test(error.message));
  fixture.read = async () => Buffer.alloc(1024 * 1024 + 1);
  await assert.rejects(planAcquisition(options(root, { up: source }, fixture)), /1 MiB/);
  assert.deepEqual(fs.readdirSync(root), []);
});

test('CLI GitHub acquisition confines authorization, refuses redirects and symlinks, then works offline', t => {
  const root = temporary(t);
  const config = { sources: {
    up: { repository: 'org/private', ref: 'branch:main', paths: ['a.md'] },
    docs: { repository: 'org/public', ref: first, paths: ['a.md'] },
    tagged: { repository: 'org/tagged', ref: 'tag:v2', paths: ['a.md'] },
  } };
  write(root, 'config.json', JSON.stringify(config));
  write(root, 'page.md', '<!-- @include(repo:up/a.md) -->\n');
  write(root, 'mock.cjs', String.raw`
    const assert = require('node:assert/strict');
    global.fetch = async (url, init) => {
      const [, repo, endpoint] = /^https:\/\/api.github.com\/repos\/org\/(private|public|tagged)\/(.+)$/.exec(url);
      assert.equal(init.redirect, 'error');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.headers.Authorization, repo === 'private' ? 'Bearer only-for-private' : undefined);
      const sha = '1'.repeat(40);
      if (process.env.MODE === 'deny') return new Response('only-for-private', { status: 403 });
      if (process.env.MODE === 'redirect') return Response.redirect('https://example.net/');
      if (process.env.MODE === 'offline') throw Error('network access forbidden');
      if (endpoint === 'commits/' + ({private: 'heads%2Fmain', public: sha, tagged: 'tags%2Fv2'})[repo]) return new Response(sha);
      if (endpoint === 'git/trees/' + sha) return Response.json({ truncated: false, tree: [
        { path: 'a.md', sha: '2'.repeat(40), mode: process.env.MODE === 'link' ? '120000' : '100644' },
      ] });
      assert.equal(endpoint, 'git/blobs/' + '2'.repeat(40));
      return new Response('Article from ' + repo);
    };
  `);
  const run = (mode, ...args) => spawnSync(process.execPath, ['-r', './mock.cjs', cli, ...args, '--root', '.', '--config', 'config.json', '--json'], {
    cwd: root, env: { ...process.env, MODE: mode, MDCOMPOSER_GITHUB_TOKEN: 'only-for-private' }, encoding: 'utf8',
  });
  const acquire = ['acquire', '--private', 'org/private'];
  for (const mode of ['deny', 'redirect', 'link']) {
    const result = run(mode, ...acquire);
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stdout + result.stderr, /only-for-private/);
    assert.equal(fs.existsSync(path.join(root, '.mdcomposer')), false);
  }
  const preview = run('ok', ...acquire, '-n');
  assert.equal(preview.status, 0, preview.stdout + preview.stderr);
  assert.doesNotMatch(preview.stdout, /only-for-private|Article from/);
  assert.equal(fs.existsSync(path.join(root, '.mdcomposer')), false);
  const acquired = run('ok', ...acquire);
  assert.equal(acquired.status, 0, acquired.stdout);
  assert.doesNotMatch(read(root, lock), /only-for-private/);
  assert.equal(run('offline', 'acquire').status, 0);
  assert.equal(run('offline', 'compose', '--refresh').status, 2);
  const result = run('offline', 'include', '--input', 'page.md');
  assert.equal(result.status, 0, result.stdout);
  assert.match(read(root, 'page.md'), /Article from private/);
  assert.deepEqual(JSON.parse(run('offline', 'include', '--input', 'page.md').stdout).changed, []);
});

test('explicit public refresh and immutable lock substitution refusal', async t => {
  const root = temporary(t);
  const sources = { up: { ...source } };
  write(root, 'page.md', '---\naudience: public\n---\n# Page\n\n<!-- @include(repo:up/docs/a.md) -->\n');
  let current = first;
  const fixture = {
    async resolve() { return current; },
    async read() { return Buffer.from('---\naudience: public\n---\n<!-- @public -->\n\n' + current); },
  };
  const opts = options(root, sources, fixture);
  const compose = { root, inputs: ['page.md'], operations: ['include'], config: { sources, audience: 'public', publication: { requirePublicMarkerForCrossRoot: true } } };
  for (const commit of [first, second]) {
    current = commit;
    applyChanges(await planAcquisition({ ...opts, refresh: true }));
    sources.up.publish = false;
    assert.match(planCompose(compose).diagnostics[0].message, /publish: true/);
    sources.up.publish = true;
    const result = planCompose(compose);
    assert.deepEqual(result.diagnostics, []);
    applyChanges(result);
    assert.ok(read(root, 'page.md').includes(commit));
    assert.deepEqual(planCompose(compose).changes, []);
  }
  write(root, 'page.md', read(root, 'page.md') + '\n[Leak](' + cache + 'docs/a.md)\n');
  assert.match(planCompose(compose).diagnostics[0].message, /Public links cannot target/);
  const data = JSON.parse(read(root, lock));
  data.sources.up.commit = '../../../../';
  write(root, lock, JSON.stringify(data, null, 2) + '\n');
  assert.match(planCompose(compose).diagnostics[0].message, /Invalid repository source lock/);
  await assert.rejects(planAcquisition({ ...opts, refresh: true }), /Invalid repository source lock/);
});
