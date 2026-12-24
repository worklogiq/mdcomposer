const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { bundleDocuments, transformBundle, readBundle, extractMarkdownLinks } = require('../dist/index.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcomposer-links-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(path.join(root,file)), {recursive:true});
    fs.writeFileSync(path.join(root,file),value);
  };
  const read = file => fs.readFileSync(path.join(root,file),'utf8');
  const doc = body => '<!-- mdcomposer:meta\naudience: public\n-->\n\n' + body;
  write('docs/public/index.md',doc('# Home\n\n[![Alt](a.png)](sub/a%20b.md?x=1&y=2#caf%C3%A9 "Title")\n\n[Here][r]\n\n[r]: sub/a%20b.md#caf%C3%A9 "Unchanged"\n\n' +
    '[Web](https://example.org) and ' + String.fromCharCode(96) + '[x](a.png)' + String.fromCharCode(96) + '\n\n~~~md\n[x](a.png)\n~~~\n'));
  write('docs/public/sub/a b.md',doc('# Topic\n\n## **Café**\n\n[Jump](#caf%C3%A9) [File](../guide.pdf)\n'));
  write('docs/public/a.png','image');
  write('docs/public/guide.pdf','file');
  bundleDocuments({root,outputDir:'portable',config:{product:'Example',version:'1',revision:'abc',toc:true,documents:['index.md','sub/a b.md'],
    assets:[{id:'cover',path:'a.png'},{id:'manual',path:'guide.pdf'}]}});
  const options = {root,inputDir:'portable',outputDir:'web',config:{kind:'static',base:'/docs/v1/'}};
  const mapping = {kind:'map',routes:{'index.md':'/p/1','sub/index.md':'/p/2','sub/a b.md':'/p/3','a.png':'/files/4','guide.pdf':'https://example.org/file/5'},
    anchors:{'sub/a b.md#café':'id-6'}};
  return {root, options, mapping, read, write};
}

test('one verified bundle supports independent static and ID destinations, including nested image links', t => {
  const {root, options, mapping, read, write} = fixture(t);
  const before = readBundle(path.join(root,'portable'));
  write('site.json', JSON.stringify(options.config));
  const run = (...args) => spawnSync(process.execPath,[path.resolve(__dirname,'../dist/mdcomposer.cli.cjs'),'transform','--root',root,'--input','portable','--config','site.json','--out','web','--json',...args],{encoding:'utf8'});
  const preview = run('--dry-run');
  assert.equal(preview.status,0,preview.stdout);
  assert.equal(fs.existsSync(path.join(root,'web')),false);
  assert.deepEqual(JSON.parse(preview.stdout).rewrites,transformBundle({...options,dryRun:true}).rewrites);
  assert.equal(run().status,0);
  assert.deepEqual(transformBundle(options).changed,[]);
  const home = read('web/index.md');
  assert.ok(home.includes('[![Alt](/docs/v1/a.png)](/docs/v1/sub/a%20b/?x=1&amp;y=2#caf%C3%A9 "Title")'),home);
  assert.ok(home.includes('[r]: /docs/v1/sub/a%20b/#caf%C3%A9 "Unchanged"'));
  assert.ok(home.includes('[Web](https://example.org)'));
  assert.equal(home.split('[x](a.png)').length,3);
  assert.ok(extractMarkdownLinks(home).some(l=>l.destination.includes('?x=1&y=2#')));
  const second = transformBundle({...options,outputDir:'mapped',config:mapping});
  assert.equal(read('mapped/sub/a b.md').split('mdcomposer:toc:start').length,2);
  assert.ok(read('mapped/sub/a b.md').includes('[Café](/p/3#id-6)'));
  assert.equal(second.routes['sub/index.md'],'/p/2');
  assert.ok(read('mapped/sub/a b.md').includes('[Jump](/p/3#id-6) [File](https://example.org/file/5)'));
  assert.ok(read('mapped/index.md').includes('/p/3?x=1&amp;y=2#id-6'));
  assert.equal(read('mapped/a.png'),'image');
  assert.equal(read('web/index.md'),home);
  assert.deepEqual(readBundle(path.join(root,'portable')),before);
});

test('destination preflight rejects unsafe, missing and ambiguous mappings and modified input', t => {
  const {root, options, mapping, write} = fixture(t);
  const attempt = config => transformBundle({...options,config});
  assert.throws(()=>attempt({kind:'static',base:'/docs/',plugin:'untrusted'}),/declarative/);
  for (const url of ['/p/2/', 'javascript:bad', '//evil.test', '/%2e%2e/private','https://u:p@host/x','/path?q=x',undefined]) {
    assert.throws(()=>attempt({...mapping,routes:{...mapping.routes,'sub/a b.md':url}}),/destination/);
  }
  assert.throws(()=>attempt({...mapping,routes:{...mapping.routes,'a.png':null}}),/index.md:\d+:\d+.*map.*a.png/);
  assert.throws(()=>attempt({...mapping,anchors:{'index.md#wrong':'x'}}),/Unknown/);
  assert.throws(()=>attempt({...mapping,routes:{...mapping.routes,'extra':'/private'}}),/excluded/);
  assert.throws(()=>transformBundle({...options,outputDir:'portable/changed'}),/overlap/);
  write('portable/a.png','modified');
  assert.throws(()=>attempt(mapping),/integrity/);
  assert.equal(fs.existsSync(path.join(root,'web')),false);
});
