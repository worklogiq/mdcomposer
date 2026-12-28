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

test('metadata belongs to the author even when an import supplies the first heading', t => {
  const {read,write,run} = fixture(t, {'host-page.md':'<!-- @include(child.md) -->\n\nTail.\n','child.md':'# Greetings\n\nHi.\n'});
  const invoke = (...args) => {
    const result = run(...args,'--input','host-page.md');
    assert.equal(result.status,0,result.stdout);
  };
  invoke('include');
  const before = read('host-page.md');
  invoke('metadata','init','--dry-run');
  assert.equal(read('host-page.md'),before);
  invoke('metadata','init');
  const first = read('host-page.md');
  assert.equal(api.parseMetadata(first).data.title,'host page');
  assert.ok(first.endsWith(before));
  invoke('metadata','init');
  assert.equal(read('host-page.md'),first);
  write('host-page.md',first.replace('host page','My own title'));
  write('child.md','# Updated\n');
  invoke('include');
  assert.equal(api.parseMetadata(read('host-page.md')).data.title,'My own title');
  assert.match(read('host-page.md'),/# Updated/);
});

test('a heading containing a comment terminator cannot truncate initialized metadata', t => {
  const {root,read} = fixture(t,{'a.md':'# Example --> Next\n\nBody.\n'});
  const options = {root,inputs:['a.md'],operations:['metadata']};
  api.applyChanges(api.planCompose(options));
  const metadata = api.parseMetadata(read('a.md'));
  assert.equal(metadata.data.title,'Example --> Next');
  assert.equal(metadata.data.audience,'internal');
  assert.deepEqual(api.planCompose(options).changes,[]);
});

test('public links and imports cannot trust conflicting metadata outside the selection', t => {
  const {root,write,read} = fixture(t, {'other.md':'---\naudience: internal\n---\n<!-- mdcomposer:meta\naudience: public\n-->\nPrivate.\n'});
  const opts = {root,inputs:['page.md'],config:{audience:'public'}};
  write('page.md','---\naudience: [public]\n---\n# Topic\n');
  const staged = api.planCompose({...opts,operations:['include'],outputDir:'stage'});
  assert.match(JSON.stringify(staged.diagnostics),/audience string/);
  assert.deepEqual(staged.changes,[]);
  for (const body of ['[See](other.md)','<!-- @include(other.md) -->','<!-- @embed(other.md) -->']) {
    write('page.md',header+body);
    if (body.startsWith('[')) assert.equal(api.lintDocuments(opts).ok,false);
    const plan = api.planCompose({...opts,operations:['include','embed']});
    assert.match(JSON.stringify(plan.diagnostics),/metadata.*other.md/i);
    assert.deepEqual(plan.changes,[]);
    assert.throws(()=>api.applyChanges(plan));
    assert.equal(read('page.md'),header+body);
  }
});

test('rebasing preserves filename delimiters, query text, headings and titles through publication', t => {
  const doc = body => header+body+'\n';
  const {root,read} = fixture(t,{
    'docs/public/index.md':doc('# Start\n\n<!-- @include(piece.md) -->'),
    'docs/public/piece.md':doc('[Detail](topic.md?tag=a\\)b&amp;copy;#topic "title")\n\n[Ref][r]\n\n[r]: topic.md?tag=a\\)b#topic'),
    'docs/public/topic.md':doc('# Topic')
  });
  const config={product:'Example',version:'1',revision:'abc',documents:['index.md','piece.md','topic.md']};
  api.bundleDocuments({root,config,outputDir:'out'});
  const text=read('out/index.md');
  assert.match(text,/#topic "title"/);
  const urls=api.extractMarkdownLinks(text).map(link=>link.destination);
  assert.ok(urls.includes('./topic.md?tag=a%29b&copy;#topic'),text);
  assert.ok(urls.includes('./topic.md?tag=a%29b#topic'),text);
  api.transformBundle({root,inputDir:'out',outputDir:'web',config:{kind:'static',base:'/docs/'}});
  assert.match(read('web/index.md'),/\/docs\/topic\/\?tag=a%29b&amp;copy;#topic "title"/);
  const link = api.rebaseMarkdownLinks('[Go](asset%23A.txt)',path.join(root,'src/page.md'),path.join(root,'out.md'),root);
  assert.equal(link,'[Go](./src/asset%23A.txt)');
});

test('misplaced output options and missing values cannot cause writes', t => {
  const {root,run,read} = fixture(t, {'page.md':'<!-- @embed(child.md) -->','child.md':'# Child'});
  const before = read('page.md');
  const plan=api.planCompose({root,inputs:['page.md'],operations:['embed']});
  fs.writeFileSync(path.join(root,'plan.json'),JSON.stringify(plan));
  for (const args of [
    ['embed','--input','page.md','--output','staged'],
    ['embed','--input','page.md','--out','-n'],
    ['apply','--plan','plan.json','--out','review'],
    ['apply','--plan','plan.json','--audience','internal'],
    ['compose','--plan','plan.json'],
    ['export-skill','--output','skill','--out','review']
  ]) {
    const result=run(...args);
    assert.equal(result.status,2,result.stdout);
    assert.equal(JSON.parse(result.stdout).diagnostics[0].ruleId,'arguments');
    assert.equal(read('page.md'),before);
    assert.deepEqual(fs.readdirSync(root).sort(),['child.md','page.md','plan.json']);
  }
});
