const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const test = require('node:test');
const api = require('../dist/index.cjs');
const cli = path.resolve(__dirname, '../dist/mdcomposer.cli.cjs');

const setup = (t, files, toc = true) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcomposer-outline-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const write = (file, content) => fs.writeFileSync(path.join(root, file), content);
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  Object.entries(files).forEach(([file, body]) => write(file, body));
  write('config.json', JSON.stringify({toc}));
  const options = {root, config:{toc}};
  const run = (...args) => cp.spawnSync(process.execPath, [cli,...args,'--root',root,'--config','config.json','--json'], {encoding:'utf8'});
  return {root, write, read, options, run};
};
const apply = options => {
  const plan = api.planCompose(options);
  assert.deepEqual(plan.diagnostics, []);
  api.applyChanges(plan);
  return plan.changes;
};
const block = output => /<!-- mdcomposer:toc:start -->\r?\n([\s\S]*?)\r?\n<!-- mdcomposer:toc:end -->/.exec(output)?.[1];

test('CLI preview and library use final composed slugs, excluding YAML, title and fenced examples', t => {
  const header = '\uFEFF---\r\ntitle: Foo\r\n---\r\n# Page\r\n\r\n<!-- mdcomposer:meta\r\naudience: public\r\n-->';
  const intro = '\r\n\r\nIntroduction.  \r\n\r\n## A *topic*!\r\n\r\n#### Café\r\n\r\n~~~md\r\n## Literal\r\n~~~\r\n';
  const directive = '<!-- @embed(./part.md#excerpt:copy) -->';
  const part = '<!-- mdcomposer:meta\naudience: public\n-->\n# Part\n\n<!-- @excerpt(copy) -->\n## A topic!\n\n<!-- @include(./child.md) -->\n<!-- @endexcerpt -->\n';
  const {options, run, read, write} = setup(t, {'page.md':header + intro + directive, 'part.md':part, 'child.md':'---\naudience: public\n---\n### Details\n'});
  const plan = api.planCompose(options);
  assert.deepEqual(plan.diagnostics, []);
  const preview = run('compose','--dry-run');
  assert.equal(preview.status, 0, preview.stdout);
  assert.deepEqual(JSON.parse(preview.stdout), plan);
  assert.equal(read('page.md'), header + intro + directive);
  const result = run('compose');
  assert.equal(result.status, 0, result.stdout);
  const output = read('page.md');
  assert.ok(output.startsWith(header));
  assert.ok(output.includes(intro + directive));
  assert.ok(output.indexOf('mdcomposer:nav:end') < output.indexOf('mdcomposer:toc:start'));
  assert.ok(output.indexOf('mdcomposer:toc:end') < output.indexOf('Introduction.'));
  assert.equal((output.match(/mdcomposer:toc:start/g) ?? []).length, 1);
  assert.equal(block(output), '- [A topic\\!](#a-topic)\r\n  - [Café](#caf%C3%A9)\r\n- [A topic\\!](#a-topic-1)\r\n  - [Details](#details)');
  assert.deepEqual([...api.headingSlugs(output)], ['page','a-topic','café','a-topic-1','details']);
  assert.deepEqual(apply(options), []);
  write('part.md', part.replace('## A topic!', '## Renamed'));
  apply(options);
  assert.match(block(read('page.md')), /Renamed/);
  assert.doesNotMatch(block(read('page.md')), /a-topic-1/);
  assert.deepEqual(apply(options), []);
});

test('index handles untitled documents, manual outlines, audience, depth, opt-out and removals', t => {
  const docs = {'empty.md':'# Empty\n','page.md':'Intro.\n\n## One\n### Child\n#### Skip\n## Two\n',
    'manual.md':'# Page\n\n## Contents\n\n- [One](#one)\n\n## One\n',
    'manual-list.md':'# A\n\n- [One](#one)\n\n## One\n',
    'off.md':'---\ntoc: false\n---\n## Off\n',
    'custom.md':'---\ntoc: {minDepth: 3, minHeadings: 1}\n---\n## Skip\n### Keep\n',
    'private.md':'---\naudience: internal\n---\n## Secret\n'};
  const {options, read, write, run} = setup(t, docs, {maxDepth:3,minHeadings:2,exclude:['two']});
  const result = run('index');
  assert.equal(result.status,0,result.stdout);
  assert.equal(block(read('page.md')), '- [One](#one)\n  - [Child](#child)');
  assert.equal(block(read('custom.md')), '- [Keep](#keep)');
  assert.ok(read('page.md').indexOf('mdcomposer:toc:end') < read('page.md').indexOf('Intro.'));
  assert.ok(read('manual.md').includes('## Contents\n\n- [One](#one)'));
  for (const name of ['index.md','manual.md','manual-list.md','empty.md','off.md']) assert.equal(block(read(name)), undefined);
  apply({...options,config:{toc:true}});
  assert.equal(block(read('manual-list.md')), undefined);
  assert.equal(block(read('manual.md')), undefined);
  assert.match(block(read('page.md')), /Skip/);
  write('page.md', read('page.md').split('## One')[0]);
  apply(options);
  assert.equal(block(read('page.md')), undefined);
  apply({...options,config:{toc:false}});
  assert.equal(block(read('custom.md')), undefined);
  assert.equal(api.lintDocuments({root:options.root}).ok,true);
});

test('legacy Home/Up below a section stays intact on an untitled page, and manual reference lists win', t => {
  const intro = 'Intro.\n\n## One\n\n';
  const nav = '<!-- mdcomposer:nav:start -->\n[Home](./index.md) | [Up](./index.md)\n<!-- mdcomposer:nav:end -->';
  const manual = '# Guide\n\n- [Go][topic]\n\n## One\n\n[topic]: #one\n';
  const {options, read} = setup(t, {'page.md':intro + nav + '\n\n## Two\n', 'manual.md':manual});
  apply(options);
  assert.ok(read('page.md').startsWith(intro + nav + '\n\n<!-- mdcomposer:toc:start -->'));
  assert.equal(block(read('page.md')), '- [One](#one)\n- [Two](#two)');
  assert.equal(block(read('manual.md')), undefined);
  assert.deepEqual(apply(options), []);
});

test('public output never inherits a stale TOC, unselected pages stay untouched and malformed spans refuse', t => {
  const stale = '<!-- mdcomposer:toc:start -->\nPrivate payload\n<!-- mdcomposer:toc:end -->';
  const header = '---\naudience: public\n---\n# Title\n\n';
  const {root, write, read} = setup(t, {'page.md':header+stale+'\n\n## Topic\n','secret.md':'# Secret\n## Not public\n'});
  const config = {audience:'public'};
  const projected = {root, config, outputDir:'out', inputs:['page.md','secret.md']};
  const changes = apply(projected);
  assert.ok(changes.every(item => !item.content.includes('Private payload') && !item.path.includes('secret')));
  assert.ok(read('page.md').includes('Private payload'));
  write('page.md', header + stale.replace('Private payload','## Topic') + '\n\n## Topic\n');
  apply({...projected,config:{...config,toc:true}});
  assert.equal(block(read('out/page.md')), '- [Topic](./page.md#topic)');
  for (const body of [stale + '\n' + stale, '<!-- mdcomposer:toc:start -->', '<!-- mdcomposer:toc:end -->', '<!-- mdcomposer:toc:begin -->']) {
    write('page.md', header + body);
    const plan = api.planCompose({...projected,config:{...config,toc:true}});
    assert.ok(plan.diagnostics.length);
    assert.deepEqual(plan.changes, []);
    assert.throws(() => api.applyChanges(plan),/errors/);
  }
  write('page.md',header + '## Topic');
  for (const toc of [{maxDepth:8},{minHeadings:0},{maxDepth:2,minDepth:4},{exclude:'wrong'},'true']) {
    assert.ok(api.planCompose({...projected, config:{...config,toc}}).diagnostics.length);
  }
});
