const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const test = require('node:test');
const api = require('../dist/index.cjs');
const cli = path.resolve(__dirname, '../dist/mdcomposer.cli.cjs');
const fixture = (t, files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcomposer-boundaries-'));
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

const header = '---\naudience: public\n---\n';
const host = header + '# Page\n\n<!-- @include(child.md) -->\n## Remains\n\n[Missing](gone.md)\n';

test('an implicitly closed block cannot consume a generated boundary or hide subsequent prose', t => {
  const { root, write, read, run } = fixture(t, {
    'a.md':host, 'other.md':header + '<!-- @include(good.md) -->', 'good.md':header + 'Good.'
  });
  for (const child of ['~~~js\nsample\n', '~~~markdown\n<!-- mdcomposer:include:end -->', '<!-- missing end', '<pre>\nraw']) {
    write('child.md',header + child);
    for (const options of [{operations:['include']},{},{config:{toc:true}},{config:{audience:'public'},outputDir:'stage'}]) {
      const p = api.planCompose({root,inputs:['a.md','other.md'],...options});
      assert.ok(p.diagnostics.some(d=>d.path==='a.md' && /child\.md/.test(d.message) && /boundary/.test(d.message)),JSON.stringify(p.diagnostics));
      assert.throws(()=>api.applyChanges(p),/errors/);
    }
    assert.equal(read('a.md'),host);
    assert.doesNotMatch(read('other.md'),/include:start/);
    assert.equal(fs.existsSync(path.join(root,'stage')),false);
  }
  const refused = run('compose','--input','a.md','--input','other.md');
  assert.equal(refused.status,1);
  assert.match(refused.stdout,/boundary/);
  assert.equal(read('a.md'),host);
  write('child.md',header + '~~~js\nsample\n~~~');
  assert.match(run('include','--input','a.md').stdout,/gone.md/);
  write('gone.md',header+'# Missing');
  const opts = {root,inputs:['a.md'],operations:['include']};
  api.applyChanges(api.planCompose(opts));
  const output=read('a.md');
  assert.match(output,/include:end -->\n## Remains/);
  assert.deepEqual(api.inspectImportRegions(output).diagnostics,[]);
  assert.deepEqual(api.planCompose(opts).changes,[]);
  write('child.md', header + '~~~md\nsample');
  assert.throws(()=>api.applyChanges(api.planCompose(opts)),/errors/);
  assert.equal(read('a.md'),output);
});

test('nested passages cannot conceal their parent even when the outer closing marker survives', t => {
  const {root,write,read} = fixture(t,{
    'a.md':header+'<!-- @embed(b.md#excerpt:part) -->\n\nTail.',
    'b.md':header+'<!-- @excerpt(part) -->\n<!-- @include(c.md) -->\n## Body\n<pre></pre>\n<!-- @endexcerpt -->',
    'c.md':header+'<pre>\nCode'
  });
  const opts={root,inputs:['a.md'],outputDir:'stage'};
  const p=api.planCompose(opts);
  assert.ok(p.diagnostics.some(d=>/boundary/.test(d.message) && /c.md/.test(d.message)),JSON.stringify(p.diagnostics));
  assert.throws(()=>api.applyChanges(p),/errors/);
  write('c.md',header+'~~~md\n<!-- mdcomposer:embed:end -->\n~~~');
  api.applyChanges(api.planCompose(opts));
  const staged=read('stage/a.md');
  assert.match(staged,/## Body/);
  assert.match(staged,/Tail\./);
  assert.equal(api.inspectImportRegions(staged).regions[0].directive.target,'../b.md#excerpt:part');
  assert.deepEqual(api.planCompose(opts).changes,[]);
});

test('only standalone controls disappear from public Markdown and transformed copies',t=>{
  const text=['<!-- @public-note --> Keep this introduction.', '<!-- @public --> Keep this sentence.',
    '<!-- mdcomposer:meta-note --> Keep this too.', '<!-- @excerpt-note --> More text.',
    '<!-- @embed-note --> Keep examples.', '<!-- @include(example.md) --> Literal.',
    '<!-- @excerpt(literal) --> Example.', '<!-- @endexcerpt --> Example.',
    '<!-- mdcomposer:meta\nowner: author\n--> Keep this explanation.',
    '~~~md\n<!-- @public -->\n<!-- @excerpt(example) -->\n~~~',
    'Ordinary <!-- @public --> example.'].join('\n\n');
  const authored=header+'# Page\n\n'+text+'\n\n<!-- @public -->\n\n<!-- @excerpt(part) -->\nKeep body.\n<!-- @endexcerpt -->\n';
  const {root,read}=fixture(t,{'docs/public/index.md':authored});
  const config={product:'sample',version:'1.0',revision:'fixture',documents:['index.md']};
  api.bundleDocuments({root,config,outputDir:'bundle'});
  api.transformBundle({root,inputDir:'bundle',outputDir:'site',config:{kind:'static',base:'/docs/'}});
  for(const dir of ['bundle','site']){
    const page=read(dir+'/index.md');
    assert.ok(page.includes(text),page);
    assert.match(page,/Keep body\./);
    assert.doesNotMatch(page,/@excerpt\(part\)|@endexcerpt -->\s*$/);
    assert.equal(page.split('<!-- @public -->').length,4);
  }
  assert.equal(read('docs/public/index.md'),authored);
});

test('standalone controls alone supply publication authority and metadata',t=>{
  const notes = '<!-- @public --> Prose.\n\n<!-- mdcomposer:meta\naudience: public\n--> Literal.';
  assert.equal(api.parseMetadata(notes).data.audience,undefined);
  const meta = '<!-- mdcomposer:meta\naudience: public\nowner: private\n-->\n';
  const {root,write,read}=fixture(t,{
    'one/a.md':header+'<!-- @include(../two/b.md) -->',
    'two/b.md':meta+notes
  });
  const options={root,inputs:['one/a.md'],operations:['include'],config:{roots:['one','two'],publication:{requirePublicMarkerForCrossRoot:true}}};
  assert.match(api.planCompose(options).diagnostics[0].message,/@public/);
  write('two/b.md',meta+'<!-- @public -->\n'+notes);
  api.applyChanges(api.planCompose(options));
  assert.ok(read('one/a.md').includes(notes));
  assert.doesNotMatch(read('one/a.md'),/private/);
});

test('the complete projection checks ownership after relocating even without presentation features',t=>{
  const orphan='<!-- mdcomposer:include:start -->\nBody.\n<!-- mdcomposer:include:end -->';
  const {root}=fixture(t,{'a.md':'# Intro\n\n'+orphan});
  const plan=api.planCompose({root,inputs:['a.md'],operations:['include'],outputDir:'stage'});
  assert.ok(plan.diagnostics.some(d=>d.path==='a.md' && /owning directive/.test(d.message)));
  assert.throws(()=>api.applyChanges(plan),/errors/);
  assert.equal(fs.existsSync(path.join(root,'stage')),false);
});
