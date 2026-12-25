const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { bundleDocuments, readBundle, transformBundle } = require('../dist/index.cjs');

// Hand-authored contract, including literal hashes and UTF-16 offsets. Never derive it from the writer.
const frozen = path.join(__dirname, 'fixtures/schema-1');
const temp = t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'schema-one-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
};
const page = cwd => JSON.parse(execFileSync(process.execPath, [path.join(__dirname, 'bundle-reader.fixture.cjs')], { cwd }));

test('schema 1 survives relocation and preserves only the published outline', t => {
  const root = temp(t);
  const input = path.join(root, 'input');
  fs.cpSync(frozen, input, {recursive:true});
  execFileSync(process.execPath, [path.resolve(__dirname, '../dist/mdcomposer.cli.cjs'), 'verify-bundle', '--root', input]);
  const {manifest} = readBundle(input);
  const article = page(input);
  assert.deepEqual(article.headings, manifest.documents[0].headings);
  assert.equal(article.outline, '<!-- mdcomposer:toc:start -->\n- [Café](#café-1)\n<!-- mdcomposer:toc:end -->');
  assert.match(article.body, /📖 Edition one\n\n\n\n## Café/);
  assert.doesNotMatch(article.body, /mdcomposer:toc/);
  transformBundle({root,inputDir:'input',outputDir:'result',config:{
    kind:'map', routes:{'index.md':'/docs','notes.txt':'/notes'}, anchors:{'index.md#café-1':'second'}
  }});
  const mapped = fs.readFileSync(path.join(root,'result/index.md'),'utf8');
  assert.deepEqual(mapped.match(/^- .+$/gm), ['- [Café](/docs#second)']);
  assert.deepEqual(page(input), article);
});

test('incompatible or damaged inventories refuse transformation before any writes', t => {
  const root = temp(t);
  const input = path.join(root,'input');
  fs.cpSync(frozen,input,{recursive:true});
  const attempt = () => transformBundle({root,inputDir:'input',outputDir:'out',config:{kind:'static',base:'/docs/'}});
  const file = path.join(input,'manifest.json');
  const original = fs.readFileSync(file,'utf8');
  for (const [edit, expected] of [
    [m => m.schemaVersion = 2, /Unsupported/],
    [m => m.documents = {}, /Malformed/],
    [m => m.assets = [null], /Malformed/],
    [m => m.assets[0].id = m.entry, /Duplicate/],
    [m => m.documents[0].id = 'alias', /mismatch/],
    [m => m.documents[0].headings[0].slug = 'wrong', /mismatch/],
    [m => m.documents[0].toc.end++, /mismatch/],
    [m => m.assets[0].sha256 = '0'.repeat(64), /mismatch/]
  ]) {
    const data = JSON.parse(original);
    edit(data);
    fs.writeFileSync(file,JSON.stringify(data));
    assert.throws(() => readBundle(input), expected);
    assert.throws(attempt, expected);
  }
  fs.writeFileSync(file,original);
  fs.unlinkSync(path.join(input,'notes.txt'));
  assert.throws(attempt,/Missing bundle file/);
  assert.equal(fs.existsSync(path.join(root,'out')),false);
});

test('source selectors precede import numbering, final IDs drive selected links and contexts', t => {
  const root = temp(t);
  const dir = path.join(root,'docs/public');
  fs.mkdirSync(dir,{recursive:true});
  const doc = (name, body, options = '') => fs.writeFileSync(path.join(dir,name),
    ('<!-- mdcomposer:meta\naudience: public\n'+options+'-->\n\n'+body+'\n').replaceAll('\n','\r\n'));
  doc('start.md','# Start 📚\n\n<!-- @embed(b.md#topic) -->\n\n[Again](b.md#topic-1)');
  doc('b.md','# B\n\n<!-- @include(c.md) -->\n\n## Topic\n\nOriginal\n\n### [*Café*](c.md)![Icon](icon.png)\n\n### Café\n\n#### Deep\n\n## Stop');
  doc('c.md','## Topic\n\nImported','toc: false\n');
  doc('empty.md','# Empty\n\n## !!!');
  fs.writeFileSync(path.join(dir,'icon.png'),'image');
  const config = {product:'atlas',version:'1',revision:'a',entry:'start.md',documents:['start.md','b.md','c.md','empty.md'],
    assets:[{id:'icon',path:'icon.png'}], contexts:{original:'b.md#topic-1'},
    toc:{minDepth:2,maxDepth:3,exclude:['café']}};
  bundleDocuments({root,outputDir:'out',config});
  const input = path.join(root,'out');
  const {files,manifest} = readBundle(input);
  const [home,b,c,empty] = manifest.documents;
  const selected = page(input);
  assert.match(selected.body,/Original/);
  assert.doesNotMatch(selected.body,/Imported|## Stop/);
  assert.deepEqual(home.headings.map(h => h.slug),['start-','topic','café','café-1','deep']);
  assert.deepEqual(b.headings.map(h => h.slug),['b','topic','topic-1','café','café-1','deep','stop']);
  assert.deepEqual(selected.outline.match(/\(#.*?\)/g),['(#topic)','(#caf%C3%A9-1)']);
  assert.match(files.get('b.md').toString().slice(b.toc.start,b.toc.end),/\(#topic\)[\s\S]*\(#topic-1\)/);
  assert.equal(c.toc,undefined);
  assert.equal(empty.headings.at(-1).slug,'');
  assert.equal(empty.toc,undefined);
});
