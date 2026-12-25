const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { planCompose, applyChanges, bundleDocuments } = require('../dist/index.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcomposer-budget-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (name, text) => fs.writeFileSync(path.join(root, name), text);
  const plan = (config, inputs=['0.md']) => planCompose({root, inputs, config, operations:['include','embed']});
  return {root, write, plan};
}

test('each edge spends budget even with tiny repeated output, and exhaustion stops the plan', t => {
  const {root, write, plan} = fixture(t);
  for (let i=0; i<=5; i++) write(i+'.md', i===5 ? '' : ('<!-- @include('+(i+1)+'.md) -->\n\n').repeat(2));
  const enough = plan({maxImports:62});
  assert.deepEqual(enough.diagnostics, []);
  assert.ok(enough.changes[0].content.length < 1024);
  const limited = plan({maxImports:61});
  assert.equal(limited.diagnostics.length, 1);
  assert.match(limited.diagnostics[0].message, /maxImports=61/);
  assert.deepEqual(limited.changes, []);
  assert.throws(()=>applyChanges(limited), /errors/);
  write('config.json', JSON.stringify({maxImports:10}));
  const cli = spawnSync(process.execPath,[path.resolve(__dirname,'../dist/mdcomposer.cli.cjs'),'compose','--root',root,
    '--config','config.json','--input','0.md','--json'], {encoding:'utf8'});
  assert.equal(cli.status,1);
  assert.match(JSON.parse(cli.stdout).diagnostics[0].message,/maxImports=10/);
  assert.equal(fs.existsSync(path.join(root,'index.md')),false);
  write('5.md','Refreshed');
  assert.ok(plan({}).changes[0].content.includes('Refreshed'));
});

test('count UTF-8 bytes before selection, share work across roots and allow exact limits', t => {
  const {write, plan} = fixture(t);
  const text = '😀\n\n<!-- @excerpt(part) -->\nOK\n<!-- @endexcerpt -->\n';
  const bytes = 2 * Buffer.byteLength(text);
  write('shared.md', text);
  const inputs = ['a.md','b.md'];
  for (const file of inputs) write(file,'<!-- @embed(shared.md#excerpt:part) -->');
  assert.deepEqual(plan({maxImportBytes:bytes},inputs).diagnostics,[]);
  assert.match(plan({maxImportBytes:bytes-1},inputs).diagnostics[0].message,/maxImportBytes/);
  assert.match(plan({maxImports:1},inputs).diagnostics[0].message,/maxImports/);
  for (const invalid of [-1,1.5,NaN,null,'10']) assert.match(plan({maxImports:invalid},inputs).diagnostics[0].message,/safe integer/);
});

test('bundle projection uses the same cumulative budget before writing', t => {
  const {root, write} = fixture(t);
  fs.mkdirSync(path.join(root,'public'));
  for (const name of ['a','b']) write('public/'+name+'.md','---\naudience: public\n---\n# Title\n\n'+(name==='a'?'<!-- @include(b.md) -->':'Body'));
  const config={product:'test',version:'1',revision:'sample',documents:['a.md','b.md'],source:'public',maxImports:0};
  assert.throws(()=>bundleDocuments({root,config,outputDir:'out'}),/maxImports=0/);
  assert.ok(!fs.existsSync(path.join(root,'out')));
});
