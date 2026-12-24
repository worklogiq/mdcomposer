const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const test = require('node:test');
const api = require('../dist/index.cjs');
const cli = path.resolve(__dirname, '../dist/mdcomposer.cli.cjs');
const fixture = (t, files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcomposer-passages-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const write = (name, content) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), {recursive:true});
    fs.writeFileSync(file, content);
  };
  for (const [name, content] of Object.entries(files)) write(name, content);
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  const run = (...args) => cp.spawnSync(process.execPath, [cli, ...args, '--root', root, '--json'], {encoding:'utf8'});
  return {root, write, read, run};
};
const embed = '<!-- @embed(./sub/source.md#excerpt:part) -->';
const region = body => '  <!-- @excerpt(part) -->\n' + body + '\n  <!-- @endexcerpt -->\n';

test('named imports refresh multiple consumers, carry only needed definitions and preserve authored bytes', t => {
  const source = '# Part\n\nDo not copy.\n\n' + region('## First\n\n[See][x] ![Logo][img]\n\n<!-- @include(./child.md) -->') +
    '\nMore omitted text.\n\n[x]: ./other.md#hello "Title"\n[img]: ./image.png\n[unused]: ./unused.md\n';
  const authored = '# Site\r\n\r\n' + embed + '\r\n\r\nManual.\r\n';
  const {root, read, write, run} = fixture(t, {
    'sub/source.md':source, 'sub/child.md':'Nested.\n', 'sub/other.md':'# Hello\n', 'sub/image.png':'image',
    'a.md':authored, 'b.md':embed, 'sub/unused.md':'# Unused\n'
  });
  const options = {root, inputs:['a.md','b.md']};
  const plan = api.planCompose(options);
  assert.deepEqual(plan.diagnostics, []);
  const preview = run('compose','--input','a.md','--input','b.md','--dry-run');
  assert.equal(preview.status, 0, preview.stdout);
  assert.deepEqual(JSON.parse(preview.stdout), plan);
  assert.equal(read('a.md'), authored);
  api.applyChanges(plan);
  for (const file of options.inputs) {
    const output = read(file);
    assert.match(output, /## First/);
    assert.match(output, /Nested\./);
    assert.match(output, /\[x\]: \.\/sub\/other.md#hello "Title"/);
    assert.match(output, /\[img\]: \.\/sub\/image.png/);
    assert.doesNotMatch(output, /unused|omitted|Do not copy|@excerpt|@endexcerpt/);
  }
  assert.equal(read('sub/source.md'), source);
  assert.deepEqual(api.planCompose(options).changes, []);
  write('sub/source.md', source.replace('## First','## Renamed'));
  const stale = api.planCompose(options);
  write('sub/child.md','New nested text.\n');
  assert.throws(() => api.applyChanges(stale), /Stale/);
  assert.equal(run('compose','--input','a.md','--input','b.md').status, 0);
  for (const file of options.inputs) assert.match(read(file), /## Renamed[\s\S]+New nested text/);
  assert.match(read('a.md'), /\r\n\r\nManual\.\r\n$/);
});

test('heading and excerpt names remain distinct, examples stay literal, whole imports omit boundaries', t => {
  const examples = '~~~md\n<!-- @endexcerpt -->\n~~~\n\n    <!-- @excerpt(part) -->\n\nInline <!-- @endexcerpt --> example.\n\n';
  const {root, read} = fixture(t, {'sub/source.md':examples + '# Part\nHeading only.\n\n## Other\n' + region('    code\n\nNo heading.'),
    'host.md':embed,'heading.md':'<!-- @embed(./sub/source.md#part) -->','whole.md':'<!-- @include(./sub/source.md) -->'});
  const plan = api.planCompose({root, operations:['embed','include']});
  assert.deepEqual(plan.diagnostics, []);
  api.applyChanges(plan);
  assert.match(read('host.md'), /\n    code\n\nNo heading\./);
  assert.doesNotMatch(read('host.md'), /Heading only/);
  assert.match(read('heading.md'), /Heading only/);
  assert.ok(read('whole.md').includes(examples));
  assert.equal(read('whole.md').match(/@excerpt\(/g).length, 1);
});

test('composing source and consumer together keeps navigation outside imports and stabilizes on first run', t => {
  const {root, read} = fixture(t, {'host.md':embed, 'sub/source.md':'# Source\n\n' + region('## Imported\n\nBody.')});
  const plan = api.planCompose({root});
  assert.deepEqual(plan.diagnostics, []);
  api.applyChanges(plan);
  assert.ok(read('host.md').indexOf('mdcomposer:nav:start') < read('host.md').indexOf(embed));
  const repeat = api.planCompose({root});
  assert.deepEqual(repeat.diagnostics, []);
  assert.deepEqual(repeat.changes, []);
});

test('bad excerpt boundaries, missing selection, cycles and audience violations refuse before writes', t => {
  const {root, write, read, run} = fixture(t, {'host.md':'# Host\n' + embed, 'sub/source.md':''});
  for (const [source, pattern, line] of [
    [region('ok') + region('duplicate'), /Duplicate/, 5],
    [region(region('nested')), /Nested/, 3],
    ['<!-- @excerpt(part) -->', /Missing @endexcerpt/, 2],
    ['<!-- @endexcerpt -->', /Unexpected/, 2],
    [region('invalid').replace('part','bad name'), /Malformed/, 2],
    [region('absent').replace('part','Part'), /Missing excerpt/, 2],
    [region('<!-- @include(../host.md) -->'), /cycle/]
  ]) {
    write('sub/source.md', '# Source\n' + source);
    const plan = api.planCompose({root, inputs:['host.md']});
    assert.match(plan.diagnostics[0].message, pattern);
    if (line) {
      assert.equal(plan.diagnostics[0].line, line);
      assert.equal(plan.diagnostics[0].path, source.includes('absent') ? 'host.md' : 'sub/source.md');
    }
    assert.throws(() => api.applyChanges(plan), /errors/);
    assert.equal(read('host.md'), '# Host\n' + embed);
  }
  write('host.md','---\naudience: public\n---\n' + embed);
  write('sub/source.md', region('Private.'));
  const result = run('embed','--input','host.md','--audience','public');
  assert.equal(result.status, 1);
  assert.match(result.stdout, /internal/);
  assert.doesNotMatch(result.stdout, /Private\./);
});
