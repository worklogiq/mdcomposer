const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const test = require('node:test');
const api = require('../dist/index.cjs');
const cli = path.resolve(__dirname, '../dist/mdcomposer.cli.cjs');
const make = (files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mdcomposer-test-'));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content);
  }
  return root;
};
const snapshot = root => {
  const found = {};
  const walk = directory => { for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(absolute); else found[path.relative(root, absolute)] = fs.readFileSync(absolute, 'utf8');
  } };
  walk(root); return found;
};
const clean = (t, root) => t.after(() => fs.rmSync(root, {recursive:true,force:true}));
const assertGood = plan => assert.deepEqual(plan.diagnostics.filter(item => item.severity === 'error'), []);

test('CommonMark AST handles reference links, images, code and duplicate headings', () => {
  const text = '# A *heading*\n# A *heading*\n\n[x][ref]\n![image](./image.png)\n\n[ref]: ./target.md "title"\n\n```md\n[ignored](missing.md)\n```\n';
  assert.deepEqual([...api.headingSlugs(text)], ['a-heading','a-heading-1']);
  const links=api.extractMarkdownLinks(text);
  assert.equal(links.length,3); assert.equal(links.some(link=>link.destination==='missing.md'),false);
  assert.equal(links.find(link=>link.kind==='reference').destination,'./target.md');
});
test('rebasing edits the parsed destination rather than resource-like title text',()=>{
  const source=path.resolve('original/example.md');const target=path.resolve('original/stage/example.md');
  const text='[x](source.md "title ](ignored)")';
  assert.equal(api.rebaseMarkdownLinks(text,source,target),'[x](../source.md "title ](ignored)")');
  const escaped='[x](source\\(copy\\).md "keep title")';
  assert.equal(api.rebaseMarkdownLinks(escaped,source,target),'[x](../source%28copy%29.md "keep title")');
  assert.equal(api.rebaseMarkdownLinks('[`label ](literal)`](source.md)',source,target),'[`label ](literal)`](../source.md)');
});
test('rebasing updates real composition directives across source and target moves',()=>{
  const root=path.resolve('original');const source=path.join(root,'guides/source.md');const destination=path.join(root,'docs/source.guide.md');
  const originalPart=path.join(root,'guides/Part.design.md');const movedPart=path.join(root,'docs/design/shared-part.design.md');
  const contents='# Source\n\n<!-- @include(./Part.design.md) -->\n\n<!-- @embed(./Part.design.md#section) -->\n\n```md\n<!-- @include(./Part.design.md) -->\n```\n\nText <!-- @embed(./Part.design.md#section) -->\n\n<!-- Example: @include(./Part.design.md) -->\n\n<!-- mdcomposer:include:start source="guides/Part.design.md" sha256="example" -->\nGenerated text.\n<!-- mdcomposer:include:end -->\n';
  const expected=contents.replace('<!-- @include(./Part.design.md) -->','<!-- @include(./design/shared-part.design.md) -->').replace('<!-- @embed(./Part.design.md#section) -->','<!-- @embed(./design/shared-part.design.md#section) -->');
  assert.equal(api.rebaseMarkdownLinks(contents,source,destination,root,{[originalPart]:movedPart}),expected);
});
test('YAML metadata supports real nested YAML and detects duplicates and overlap', () => {
  const result=api.parseMetadata('---\ntitle: Example\nindex:\n  include: false\ntags: [one, two]\n---\n# Example\n');
  assert.deepEqual(result.issues,[]); assert.equal(result.data.index.include,false);
  assert.deepEqual(result.data.tags,['one','two']);
  assert.ok(api.parseMetadata('---\ntitle: A\ntitle: B\n---\n').issues.length);
  assert.ok(api.parseMetadata('---\ntitle: A\n---\n<!-- mdcomposer:meta\ntitle: B\n-->').issues.length);
  assert.equal(api.validateMetadata('# A\n',['title'])[0].ruleId,'metadata');
});
test('legacy Status fields are inspectable without inventing acceptance',()=>{
  const result=api.parseMetadata('# Example\n\n## Status\n\n- state: draft\n- audience: public\n- last-updated: 2026-11-25\n\n---\n\n## Content\nBody.\n');
  assert.equal(result.data.state,'draft');assert.equal(result.data.audience,'public');
  assert.equal(api.parseMetadata('# A\nNo metadata.').data.state,undefined);
});
test('only authored top-level metadata and visible legacy fields select an audience',()=>{
  for (const text of [
    '~~~md\n## Status\n- audience: public\n~~~',
    '## Status\n\n    audience: public\n',
    '## Status\n\n~~~md\n- audience: public\n~~~',
    '## Status\n\n<!-- example\naudience: public\n-->',
    '> <!-- mdcomposer:meta\n> audience: public\n> -->',
    'Inline <!-- mdcomposer:meta\naudience: public\n--> example',
    '<!-- mdcomposer:include:start -->\n## Status\n\n- audience: public\n<!-- mdcomposer:include:end -->',
    '<!-- mdcomposer:toc:start -->\n<!-- mdcomposer:meta\naudience: public\n-->\n<!-- mdcomposer:toc:end -->'
  ]) assert.equal(api.parseMetadata(text).data.audience, undefined, text);
  const mixed='\uFEFF~~~\r\n## Status\r\naudience: public\r\n~~~\r\n## Status\r\n\r\nstate: ready\r\naudience: internal\r\n';
  assert.deepEqual(api.parseMetadata(mixed).data, {state:'ready', audience:'internal'});
});
test('valid empty frontmatter is an empty mapping with or without final newline',()=>{
  for(const text of ['---\n---','---\n---\n','# Heading\n']) {
    const result=api.parseMetadata(text);assert.deepEqual(result.issues,[]);assert.deepEqual(result.data,{});
    assert.equal(result.hasMetadata,text.startsWith('---'));
  }
});
test('legacy visible Status backticks and punctuation remain scalar values',()=>{
  const result=api.parseMetadata('# Example\n\n## Status\n\n- state: `draft`\n- concept: `edge-expansion`\n- scope: API: adapter boundary\n\n## Content\nBody.\n');
  assert.deepEqual(result.issues,[]);assert.equal(result.data.state,'draft');assert.equal(result.data.concept,'edge-expansion');assert.equal(result.data.scope,'API: adapter boundary');
  assert.ok(api.parseMetadata('---\nstate: `draft`\n---\n').issues.length,'Canonical YAML stays strict');
});
test('existing directories accept navigation links and select only real index or README targets',t=>{
  const root=make({'a.md':'# A\n[Empty directory](./empty/)\n[Templates](./templates/)\n[README heading](./templates/#details)\n[Index heading](./with-index/#details)\n[Extensionless](./topic#details)\n','templates/README.md':'# Templates\n\n## Details\n','with-index/index.md':'# Index\n\n## Details\n','topic.md':'# Topic\n\n## Details\n'});clean(t,root);fs.mkdirSync(path.join(root,'empty'));
  const good=api.lintDocuments({root});assert.equal(good.ok,true,JSON.stringify(good.diagnostics));
  fs.writeFileSync(path.join(root,'a.md'),'# A\n[Missing heading](./templates/#absent)\n[No directory heading](./empty/#details)\n[Outside](../escape/)\n');
  const bad=api.lintDocuments({root});assert.equal(bad.ok,false);assert.equal(bad.diagnostics.length,3);assert.ok(bad.diagnostics.some(item=>/leaves repository/.test(item.message)));
});
test('unresolved explicit reference links are diagnosed outside code',t=>{
  const root=make({'a.md':'# A\n[broken][missing]\n\n`[literal][missing]`\n'});clean(t,root);
  const result=api.lintDocuments({root});assert.equal(result.diagnostics.length,1);assert.match(result.diagnostics[0].message,/definition/);
});
test('validates heading fragments, references, images and encoded paths', t => {
  const root=make({'a.md':'# A\n[good](./with%20space.md#target)\n[ref][r]\n![x](./image.png)\n\n[r]: ./with%20space.md#target\n','with space.md':'# Target\n','image.png':'fixture'}); clean(t,root);
  assert.equal(api.lintDocuments({root}).ok,true);
  fs.writeFileSync(path.join(root,'a.md'),'# A\n[bad](./with%20space.md#absent)\n');
  const result=api.lintDocuments({root}); assert.equal(result.ok,false); assert.match(result.diagnostics[0].message,/fragment/);
});
test('detects same-document heading failures and ignores fenced examples', t => {
  const root=make({'a.md':'# A\n[bad](#absent)\n\n```md\n[x](missing.md)\n```\n'}); clean(t,root);
  const result=api.lintDocuments({root}); assert.equal(result.diagnostics.length,1); assert.match(result.diagnostics[0].message,/fragment/);
});
test('separate lint invocations observe changed targets after repeated shared references',t=>{
  const files={'target.md':'# Target\n'};
  for(let index=0;index<12;index+=1) files[`source-${index}.md`]=`# Source ${index}\n\n[First](./target.md#target)\n[Again](./target.md#target)\n`;
  const root=make(files);clean(t,root);assert.equal(api.lintDocuments({root}).ok,true);
  fs.writeFileSync(path.join(root,'target.md'),'# Changed\n');
  const changed=api.lintDocuments({root});assert.equal(changed.ok,false);assert.equal(changed.diagnostics.filter(item=>/fragment/.test(item.message)).length,24);
});
test('checks containment and does not follow symlink inputs', t => {
  const root=make({'a.md':'# A\n[escape](../outside.md)\n'}); clean(t,root);
  assert.equal(api.lintDocuments({root}).ok,false);
  try { fs.symlinkSync(root,path.join(root,'linked'),'junction'); }
  catch(error) { if(['EPERM','EACCES','ENOTSUP'].includes(error.code)) return t.skip('Host does not permit test symlinks'); throw error; }
  assert.equal(api.lintDocuments({root}).ok,false);
});
test('index planning is read-only and byte-idempotent after first application', t => {
  const root=make({'docs/a.md':'# A\n','docs/sub/b.md':'# B\n'}); clean(t,root);
  const before=snapshot(root); const options={root,config:{roots:['docs']},operations:['index']};
  const first=api.planCompose(options); assertGood(first); assert.deepEqual(snapshot(root),before);
  api.applyChanges(first); assert.ok(fs.existsSync(path.join(root,'docs/index.md')));
  const second=api.planCompose(options); assertGood(second); assert.equal(second.changes.length,0);
});
test('manual index prose remains unchanged', t => {
  const root=make({'docs/index.md':'# Carefully maintained\n\nCustom navigation.\n','docs/a.md':'# A\n'}); clean(t,root);
  const plan=api.planCompose({root,config:{roots:['docs']},operations:['index']}); assertGood(plan); api.applyChanges(plan);
  assert.equal(fs.readFileSync(path.join(root,'docs/index.md'),'utf8'),'# Carefully maintained\n\nCustom navigation.\n');
});
test('generated index preserves surrounding authored content and refuses malformed markers', t => {
  const root=make({'docs/index.md':'# Docs\n\nAuthored intro.\n\n<!-- mdcomposer:index:start -->\nOld\n<!-- mdcomposer:index:end -->\n\nAuthored end.\n','docs/a.md':'# A\n'}); clean(t,root);
  const plan=api.planCompose({root,config:{roots:['docs']},operations:['index']}); assertGood(plan); api.applyChanges(plan);
  const output=fs.readFileSync(path.join(root,'docs/index.md'),'utf8'); assert.match(output,/Authored intro/); assert.match(output,/Authored end/);
  fs.writeFileSync(path.join(root,'docs/a.md'),'# A\n<!-- mdcomposer:nav:start -->\n');
  const broken=api.planCompose({root,config:{roots:['docs']},operations:['index']}); assert.ok(broken.diagnostics.length); assert.throws(()=>api.applyChanges(broken),/errors/);
});
test('whole include strips machine metadata, rebases references and records provenance', t => {
  const root=make({'docs/index.md':'# Docs\n','docs/a.md':'# A\n\n<!-- @include(./sub/b.md) -->\n','docs/sub/b.md':'---\ntitle: B\naudience: internal\n---\n# B\n\n<!-- mdcomposer:nav:start -->\n[Home](../index.md)\n<!-- mdcomposer:nav:end -->\n\n[Target][r]\n\n[r]: ./target.md#target\n','docs/sub/target.md':'# Target\n'}); clean(t,root);
  const options={root,config:{roots:['docs']},operations:['include']};
  const plan=api.planCompose(options); assertGood(plan); api.applyChanges(plan);
  const output=fs.readFileSync(path.join(root,'docs/a.md'),'utf8');
  assert.match(output,/@include/); assert.match(output,/sha256="[a-f0-9]{64}"/); assert.match(output,/\.\/sub\/target.md#target/);
  assert.doesNotMatch(output,/title: B|mdcomposer:nav:start/);
  const repeated=api.planCompose(options); assertGood(repeated); assert.equal(repeated.changes.length,0);
});
test('embed supports full-body compatibility and bounded heading excerpts', t => {
  const root=make({'a.md':'# A\n\n<!-- @embed(./b.md#chosen) -->\n','b.md':'# B\nIntro\n\n## Chosen\nKeep.\n\n### Child\nAlso keep.\n\n## Other\nOmit.\n'}); clean(t,root);
  const plan=api.planCompose({root,operations:['embed']}); assertGood(plan); api.applyChanges(plan);
  const output=fs.readFileSync(path.join(root,'a.md'),'utf8'); assert.match(output,/Keep/); assert.match(output,/Also keep/); assert.doesNotMatch(output,/Omit/);
  fs.writeFileSync(path.join(root,'a.md'),'# A\n\n<!-- @embed(./b.md) -->\n');
  const full=api.planCompose({root,operations:['embed']}); assertGood(full); assert.match(full.changes.find(c=>c.path==='a.md').content,/Omit/);
});
test('nested imports expand once and composition directives in code remain literal', t => {
  const root=make({'a.md':'# A\n\n<!-- @include(./b.md) -->\n\n```md\n<!-- @include(./missing.md) -->\n```\n','b.md':'# B\n\n<!-- @embed(./c.md#chosen) -->\n','c.md':'# C\n\n## Chosen\nNested text.\n'}); clean(t,root);
  const plan=api.planCompose({root,operations:['include','embed']}); assertGood(plan); api.applyChanges(plan);
  const output=fs.readFileSync(path.join(root,'a.md'),'utf8'); assert.match(output,/Nested text/); assert.match(output,/include\(\.\/missing/);
  assert.equal((output.match(/mdcomposer:include:start/g)||[]).length,1);
});
for(const [label,files,config] of [
  ['missing import',{'a.md':'<!-- @include(./missing.md) -->\n'},{}],
  ['cycle',{'a.md':'<!-- @include(./b.md) -->\n','b.md':'<!-- @include(./a.md) -->\n'},{}],
  ['depth bound',{'a.md':'<!-- @include(./b.md) -->\n','b.md':'# B\n'},{maxDepth:1}],
  ['size bound',{'a.md':'<!-- @include(./b.md) -->\n','b.md':'# B\nLong text'},{maxExpansionBytes:12}],
  ['heading absent',{'a.md':'<!-- @embed(./b.md#absent) -->\n','b.md':'# B\n'},{}],
  ['include fragment',{'a.md':'<!-- @include(./b.md#b) -->\n','b.md':'# B\n'},{}],
  ['network import',{'a.md':'<!-- @include(https://example.com/a.md) -->\n'},{}],
  ['non-Markdown import',{'a.md':'<!-- @include(./b.txt) -->\n','b.txt':'Text'},{}],
]) test(`${label} refuses before mutation`, t=>{
  const root=make(files);clean(t,root);const before=snapshot(root);
  const plan=api.planCompose({root,config,operations:['include','embed']});assert.ok(plan.diagnostics.some(d=>d.severity==='error'));
  assert.throws(()=>api.applyChanges(plan),/errors/);assert.deepEqual(snapshot(root),before);
});
test('public import requires explicit source audience and cross-root marker',t=>{
  const root=make({'public/a.md':'---\naudience: public\n---\n# A\n\n<!-- @embed(../internal/b.md) -->\n','internal/b.md':'# Internal\n'});clean(t,root);
  const options={root,config:{roots:['public','internal'],publication:{requirePublicMarkerForCrossRoot:true}},operations:['embed']};
  assert.ok(api.planCompose(options).diagnostics.length);
  fs.writeFileSync(path.join(root,'internal/b.md'),'---\naudience: public\n---\n# Shared\n');
  assert.match(api.planCompose(options).diagnostics[0].message,/public -->/);
  fs.appendFileSync(path.join(root,'internal/b.md'),'\n<!-- @public -->\n');
  assertGood(api.planCompose(options));
});
test('public cross-root import cannot substitute default audience for explicit source metadata',t=>{
  const root=make({'public/a.md':'---\naudience: public\n---\n# A\n\n<!-- @embed(../shared/b.md) -->\n','shared/b.md':'# Shared\n\n<!-- @public -->\n'});clean(t,root);
  const plan=api.planCompose({root,config:{roots:['public','shared'],defaultAudience:'public',publication:{requirePublicMarkerForCrossRoot:true}},operations:['embed']});
  assert.ok(plan.diagnostics.some(item=>item.severity==='error'));assert.throws(()=>api.applyChanges(plan),/errors/);
});
test('public navigation indexes retain public audience and imports ignore markers in code',t=>{
  const root=make({'public/a.md':'---\naudience: public\n---\n# A\n\n<!-- @embed(../internal/b.md) -->\n','internal/b.md':'---\naudience: public\n---\n# Shared\n\n```md\n<!-- @public -->\n```\n'});clean(t,root);
  const config={roots:['public','internal'],publication:{requirePublicMarkerForCrossRoot:true}};
  assert.ok(api.planCompose({root,config}).diagnostics.some(item=>/public -->/.test(item.message)));
  fs.appendFileSync(path.join(root,'internal/b.md'),'\n<!-- @public -->\n');
  const plan=api.planCompose({root,config});assertGood(plan);api.applyChanges(plan);
  assert.equal(api.parseMetadata(fs.readFileSync(path.join(root,'public/index.md'),'utf8')).data.audience,'public');
  const second=api.planCompose({root,config});assertGood(second);assert.equal(second.changes.length,0);
});
test('metadata examples in fenced code do not become document metadata',()=>{
  const result=api.parseMetadata('# Example\n\n```md\n<!-- mdcomposer:meta\nstate: accepted\n-->\n```\n');
  assert.equal(result.hasMetadata,false);assert.deepEqual(result.issues,[]);
});
test('metadata initialization uses draft and never overwrites existing metadata',t=>{
  const root=make({'a.md':'# A\n','b.md':'---\ntitle: Existing\nstate: accepted\n---\n# B\n'});clean(t,root);
  const options={root,config:{requiredMetadata:['title','state']},operations:['metadata']};const plan=api.planCompose(options);assertGood(plan);api.applyChanges(plan);
  assert.equal(api.parseMetadata(fs.readFileSync(path.join(root,'a.md'),'utf8')).data.state,'draft');
  assert.equal(api.parseMetadata(fs.readFileSync(path.join(root,'b.md'),'utf8')).data.state,'accepted');
  assert.equal(api.planCompose(options).changes.length,0);
});
test('stale transitive sources and destination conflicts refuse entire plan',t=>{
  const root=make({'a.md':'# A\n<!-- @include(./b.md) -->\n','b.md':'# B\n'});clean(t,root);
  const plan=api.planCompose({root,inputs:['a.md'],operations:['include']});assertGood(plan);
  fs.appendFileSync(path.join(root,'b.md'),'Changed.\n');const before=snapshot(root);
  assert.throws(()=>api.applyChanges(plan),/Stale/);assert.deepEqual(snapshot(root),before);
  const bad={format:1,root,sources:{},diagnostics:[],operations:[],changes:[{path:'new.md',beforeHash:null,content:'New'},{path:'b.md',beforeHash:null,content:'Overwrite'}]};
  assert.throws(()=>api.applyChanges(bad),/conflict/);assert.equal(fs.existsSync(path.join(root,'new.md')),false);
});
test('plan validation rejects traversal and planned file/directory collisions',t=>{
  const root=make({'a.md':'# A\n'});clean(t,root);
  const base={format:1,root,sources:{},diagnostics:[],operations:[]};
  assert.throws(()=>api.applyChanges({...base,changes:[{path:'../escape.md',beforeHash:null,content:'x'}]}),/leaves/);
  assert.throws(()=>api.applyChanges({...base,changes:[{path:'new',beforeHash:null,content:'x'},{path:'new/a.md',beforeHash:null,content:'x'}]}),/collision/);
});
test('CLI requires explicit root, validates arguments, and offers read-only JSON dry-run',t=>{
  const root=make({'a.md':'# A\n'});clean(t,root);const before=snapshot(root);
  const run=args=>cp.spawnSync(process.execPath,[cli,...args],{encoding:'utf8'});
  assert.equal(run(['--help']).status,0);assert.equal(run(['compose']).status,2);assert.equal(run(['nonsense','--root',root]).status,2);
  const preview=run(['compose','--root',root,'--dry-run','--json']);assert.equal(preview.status,0,preview.stderr);assert.ok(JSON.parse(preview.stdout).changes.length);
  assert.deepEqual(snapshot(root),before);
});
test('staging output rewrites references to staged Markdown and leaves sources untouched',t=>{
  const root=make({'docs/a.md':'# A\n\n[Other](./b.md#b)\n\n<!-- @embed(./b.md#b) -->\n','docs/b.md':'# B\nBody.\n'});clean(t,root);
  const before=snapshot(root);
  const plan=api.planCompose({root,config:{roots:['docs']},operations:['embed','index'],outputDir:'generated'});assertGood(plan);api.applyChanges(plan);
  assert.equal(fs.readFileSync(path.join(root,'docs/a.md'),'utf8'),before[path.join('docs','a.md')]);
  assert.match(fs.readFileSync(path.join(root,'generated/docs/a.md'),'utf8'),/\.\/b.md#b/);
  assert.equal(api.lintDocuments({root,inputs:['generated/docs']}).ok,true);
});
test('bundled library supports both CommonJS and ESM',async()=>{
  const esm=await import('../dist/index.js');assert.equal(typeof esm.planCompose,'function');assert.equal(typeof api.planCompose,'function');
});

test('include and embed preserve exact authored bytes with CRLF and mixed line endings',t=>{
  for(const operation of ['include','embed']) for(const newline of ['\n','\r\n']) {
    const prefix=`\uFEFF# Local  ${newline}${newline}Authored café.\r\n\n  <!-- @${operation}(./source.md) -->`;
    const suffix=`${newline}\r\nAfter.  \r\n\n`;
    const root=make({'local.md':prefix+suffix,'source.md':'# Source\r\n\r\nInherited.\r\n'});clean(t,root);
    const options={root,inputs:['local.md'],operations:[operation]};
    const first=api.planCompose(options);assertGood(first);api.applyChanges(first);
    const read=()=>fs.readFileSync(path.join(root,'local.md'),'utf8');
    const removeGenerated=text=>text.replace(new RegExp(`(?:\\r\\n|\\n)<!-- mdcomposer:${operation}:start[^]*?<!-- mdcomposer:${operation}:end -->`),'');
    assert.equal(removeGenerated(read()),prefix+suffix);
    assert.match(read(),new RegExp(`-->${newline}<!-- mdcomposer:${operation}:start`));
    assert.equal(api.planCompose(options).changes.length,0);
    fs.writeFileSync(path.join(root,'source.md'),'# Source\n\nUpdated.\n');
    const updated=api.planCompose(options);assertGood(updated);api.applyChanges(updated);
    assert.equal(removeGenerated(read()),prefix+suffix);assert.match(read(),/Updated/);
    assert.equal(api.planCompose(options).changes.length,0);
  }
});

test('index and navigation refresh replaces only managed marker spans',t=>{
  const metadata='<!-- mdcomposer:meta\r\ntitle: Local\r\naudience: internal\r\n-->\r\n';
  const indexPrefix='# Docs  \r\n\r\n'+metadata+'Authored intro.  \r\n\n';
  const indexSuffix='\r\n\nAuthored ending.  \r\n\r\n';
  const pagePrefix='# A  \r\n\r\n'+metadata+'Before.\n\n';
  const pageSuffix='\n\r\nAfter.  \r\n\n';
  const root=make({'docs/index.md':indexPrefix+'<!-- mdcomposer:index:start -->\r\nOld\r\n<!-- mdcomposer:index:end -->'+indexSuffix,'docs/a.md':pagePrefix+'<!-- mdcomposer:nav:start -->\nOld\n<!-- mdcomposer:nav:end -->'+pageSuffix});clean(t,root);
  const options={root,config:{roots:['docs']},operations:['index']};
  const plan=api.planCompose(options);assertGood(plan);api.applyChanges(plan);
  const index=fs.readFileSync(path.join(root,'docs/index.md'),'utf8');
  const page=fs.readFileSync(path.join(root,'docs/a.md'),'utf8');
  assert.equal(index.slice(0,index.indexOf('<!-- mdcomposer:index:start -->')),indexPrefix);
  assert.equal(index.slice(index.indexOf('<!-- mdcomposer:index:end -->')+'<!-- mdcomposer:index:end -->'.length),indexSuffix);
  assert.equal(page.slice(0,page.indexOf('<!-- mdcomposer:nav:start -->')),pagePrefix);
  assert.equal(page.slice(page.indexOf('<!-- mdcomposer:nav:end -->')+'<!-- mdcomposer:nav:end -->'.length),pageSuffix);
  assert.equal(api.planCompose(options).changes.length,0);
});

test('metadata and first navigation insertion retain original whitespace and line endings',t=>{
  for(const operations of [['metadata'],['index']]) {
    const authored='\uFEFF# A  \r\n\r\n\nBody.  \n\r\n';
    const root=make({'a.md':authored});clean(t,root);
    const options={root,inputs:['a.md'],operations};
    const first=api.planCompose(options);assertGood(first);api.applyChanges(first);
    let result=fs.readFileSync(path.join(root,'a.md'),'utf8');
    if(operations[0]==='metadata') result=result.replace(/\r\n\r\n<!-- mdcomposer:meta[^]*?-->/,'');
    else result=result.replace(/\r\n\r\n<!-- mdcomposer:nav:start[^]*?<!-- mdcomposer:nav:end -->/,'');
    assert.equal(result,authored);assert.equal(api.planCompose(options).changes.length,0);
  }
});

test('composition targetMap maps inherited AST destinations without editing authored links or provenance',t=>{
  const root=make({'local.md':'# Local\n[Authored](./source/other.md#details)\n\n<!-- @include(./source/part.md) -->\n','source/part.md':'# Part\n\n[Other](./other.md#details)\n[Reference][ref]\n![Image](./logo.png)\n\n[ref]: ./other.md#details "Title"\n\n```md\n[Example](./other.md)\n```\n','source/other.md':'# Other\n\n## Details\n','source/logo.png':'image','canonical.md':'# Canonical\n\n## Details\n'});clean(t,root);
  const options={root,inputs:['local.md'],operations:['include'],targetMap:{'source/other.md':'canonical.md'}};
  const plan=api.planCompose(options);assertGood(plan);api.applyChanges(plan);
  const output=fs.readFileSync(path.join(root,'local.md'),'utf8');
  assert.match(output,/\[Authored\]\(\.\/source\/other.md#details\)/);
  assert.match(output,/\[Other\]\(\.\/canonical.md#details\)/);
  assert.match(output,/\[ref\]: \.\/canonical.md#details "Title"/);
  assert.match(output,/source="source\/part.md"/);assert.match(output,/\[Example\]\(\.\/other.md\)/);
  assert.equal(api.planCompose(options).changes.length,0);
});

test('composition targetMap resolves nested links once and composes with outputDir relocation',t=>{
  const root=make({'docs/local.md':'# Local\n\n<!-- @include(../source/part.md) -->\n','source/part.md':'# Part\n\n<!-- @embed(./nested/child.md) -->\n','source/nested/child.md':'# Child\n\n[Details](../other.md#details)\n','source/other.md':'# Source\n\n## Details\n','docs/canonical.md':'# Canonical\n\n## Details\n'});clean(t,root);
  const before=snapshot(root);
  const plan=api.planCompose({root,inputs:['docs'],operations:['include','embed'],targetMap:{'source/other.md':'docs/canonical.md'},outputDir:'staged'});assertGood(plan);api.applyChanges(plan);
  assert.match(fs.readFileSync(path.join(root,'staged/docs/local.md'),'utf8'),/\[Details\]\(\.\/canonical.md#details\)/);
  assert.equal(fs.readFileSync(path.join(root,'docs/local.md'),'utf8'),before[path.join('docs','local.md')]);
});

test('composition targetMap refuses unsafe, ambiguous and absent identities before writes',t=>{
  const root=make({'local.md':'# Local\n\n<!-- @include(./source.md) -->\n','source.md':'# Source\n','target.md':'# Target\n'});clean(t,root);
  for(const targetMap of [null,[],{'../escape.md':'target.md'},{'source.md':'../escape.md'},{'/source.md':'target.md'},{'source.md':'https://example.com/target.md'},{'source.md':'target.md#target'},{'source.md':'target.md?query'},{'source.md':'target.txt'},{'missing.md':'target.md'},{'source.md':'missing.md'},{'source.md':'target.md','./source.md':'target.md'},{'source.md':'target.md','SOURCE.md':'target.md'}]) {
    const before=snapshot(root);const plan=api.planCompose({root,inputs:['local.md'],operations:['include'],targetMap});
    assert.ok(plan.diagnostics.some(item=>item.severity==='error'),JSON.stringify(targetMap));
    assert.throws(()=>api.applyChanges(plan),/errors/);assert.deepEqual(snapshot(root),before);
  }
});

test('existing imported regions retain every byte outside marker spans and leave unselected operations intact',t=>{
  const prefix='\uFEFF# Local  \r\n\r\n  <!-- @include(./source.md) -->\r\n\n';
  const suffix='\r\n\nAfter.  \r\n';
  const embedded='\n<!-- @embed(./source.md) -->\n<!-- mdcomposer:embed:start source="source.md" sha256="old" -->\nOld embed.\n<!-- mdcomposer:embed:end -->\n';
  const root=make({'local.md':prefix+'<!-- mdcomposer:include:start source="source.md" sha256="old" -->\nOld include.\n<!-- mdcomposer:include:end -->'+suffix+embedded,'source.md':'# Source\nUpdated.\n'});clean(t,root);
  const options={root,inputs:['local.md'],operations:['include']};const first=api.planCompose(options);assertGood(first);api.applyChanges(first);
  const output=fs.readFileSync(path.join(root,'local.md'),'utf8');
  assert.equal(output.slice(0,output.indexOf('<!-- mdcomposer:include:start')),prefix);
  assert.equal(output.slice(output.indexOf('<!-- mdcomposer:include:end -->')+'<!-- mdcomposer:include:end -->'.length),suffix+embedded);
  assert.equal(api.planCompose(options).changes.length,0);
});

test('mapped canonical targets are hash-bound and final projected headings are validated',t=>{
  const root=make({'local.md':'# Local\n\n<!-- @include(./source.md) -->\n','source.md':'# Source\n\n[Section](./other.md#details)\n','other.md':'# Other\n\n## Details\n','canonical.md':'# Canonical\n\n## Details\n'});clean(t,root);
  const options={root,inputs:['local.md'],operations:['include'],targetMap:{'other.md':'canonical.md'}};
  const plan=api.planCompose(options);assertGood(plan);assert.match(plan.sources['canonical.md'],/^[a-f0-9]{64}$/);assert.match(plan.sources['other.md'],/^[a-f0-9]{64}$/);
  fs.appendFileSync(path.join(root,'canonical.md'),'Changed.\n');const before=snapshot(root);
  assert.throws(()=>api.applyChanges(plan),/Stale plan source: canonical.md/);assert.deepEqual(snapshot(root),before);
  fs.writeFileSync(path.join(root,'canonical.md'),'# Canonical\n\n<!-- @embed(./other.md#details) -->\n');
  const projected=api.planCompose({...options,inputs:['local.md','canonical.md'],operations:['include','embed']});assertGood(projected);api.applyChanges(projected);
  fs.writeFileSync(path.join(root,'canonical.md'),'# Wrong heading\n');
  const invalid=api.planCompose(options);assert.ok(invalid.diagnostics.some(item=>/Missing heading fragment: .\/canonical.md#details/.test(item.message)));
  assert.throws(()=>api.applyChanges(invalid),/errors/);
});

test('targetMap applies once at the outer import boundary even for chained identities',t=>{
  const root=make({'local.md':'# Local\n\n<!-- @include(./part.md) -->\n','part.md':'# Part\n\n<!-- @include(./child.md) -->\n','child.md':'# Child\n\n[Other](./other.md)\n','other.md':'# Other\n','canonical.md':'# Canonical\n','second.md':'# Second\n'});clean(t,root);
  const plan=api.planCompose({root,inputs:['local.md'],operations:['include'],targetMap:{'other.md':'canonical.md','canonical.md':'second.md'}});assertGood(plan);
  assert.match(plan.changes.find(change=>change.path==='local.md').content,/\[Other\]\(\.\/canonical.md\)/);
});

test('targetMap preserves unselected inherited import selection while relocating its directive',t=>{
  const root=make({'docs/local.md':'# Local\n\n<!-- @include(../source/part.md) -->\n','source/part.md':'# Part\n\n[Other](./other.md#details)\n\n<!-- @embed(./other.md#details) -->\n','source/other.md':'# Original other\n\n## Details\nOriginal selection.\n','docs/canonical.md':'# Canonical\n\n## Details\nCanonical content.\n'});clean(t,root);
  const plan=api.planCompose({root,inputs:['docs/local.md'],operations:['include'],targetMap:{'source/other.md':'docs/canonical.md'}});assertGood(plan);
  const output=plan.changes.find(change=>change.path==='docs/local.md').content;
  assert.match(output,/\[Other\]\(\.\/canonical.md#details\)/);
  assert.match(output,/<!-- @embed\(\.\.\/source\/other.md#details\) -->/);
  assert.doesNotMatch(output,/@embed\(\.\/canonical.md/);
});

test('targetMap does not follow symlink identities outside selected inputs',t=>{
  const root=make({'local.md':'# Local\n\n<!-- @include(./source.md) -->\n','source.md':'# Source\n','target.md':'# Target\n'});clean(t,root);
  try { fs.symlinkSync(path.join(root,'target.md'),path.join(root,'linked.md'),'file'); }
  catch(error) { if(['EPERM','EACCES','ENOTSUP'].includes(error.code)) return t.skip('Host does not permit file symlinks'); throw error; }
  const before=snapshot(root);
  const plan=api.planCompose({root,inputs:['local.md'],operations:['include'],targetMap:{'source.md':'linked.md'}});
  assert.ok(plan.diagnostics.some(item=>/Symlink or junction/.test(item.message)));assert.throws(()=>api.applyChanges(plan),/errors/);assert.deepEqual(snapshot(root),before);
});

test('BOM-prefixed link rebasing uses original source byte offsets',()=>{
  const source=path.resolve('original/a.md');const destination=path.resolve('original/nested/a.md');
  assert.equal(api.rebaseMarkdownLinks('\uFEFF# A\r\n[Link](./target.md#target)\r\n',source,destination),'\uFEFF# A\r\n[Link](../target.md#target)\r\n');
});

test('import region inspection identifies exact BOM-aware UTF-8 spans and ordered repeated regions',()=>{
  const first='<!-- mdcomposer:include:start source="source.md" sha256="old" -->\r\nInherited café.\r\n<!-- mdcomposer:include:end -->';
  const second='<!-- mdcomposer:embed:start source="source.md" sha256="old" -->\nInherited next.\n<!-- mdcomposer:embed:end -->';
  const prefix='\uFEFF# Local\r\n\r\nAuthored \u{1F600}.  \n';const between='\r\n\r\nMiddle.\n\n';const contents=prefix+first+between+second+'\nAfter.\n';
  const result=api.inspectImportRegions(contents);assert.deepEqual(result.diagnostics,[]);
  assert.deepEqual(result.regions,[{kind:'include',start:prefix.length,end:prefix.length+first.length,sha256:api.sha256(Buffer.from(first,'utf8'))},{kind:'embed',start:prefix.length+first.length+between.length,end:prefix.length+first.length+between.length+second.length,sha256:api.sha256(Buffer.from(second,'utf8'))}]);
  const outside=api.inspectImportRegions(contents.replace('Authored','Changed authored'));
  assert.deepEqual(outside.regions.map(region=>region.sha256),result.regions.map(region=>region.sha256));
  assert.notEqual(api.inspectImportRegions(contents.replace('Inherited café.','Edited payload.')).regions[0].sha256,result.regions[0].sha256);
  assert.notEqual(api.inspectImportRegions(contents.replace('source="source.md"','source="edited.md"')).regions[0].sha256,result.regions[0].sha256);
});

test('import region inspection ignores code and inline prose examples and unrelated generated regions',()=>{
  const contents='# Examples\n\n```md\n<!-- mdcomposer:include:start -->\nLiteral.\n<!-- mdcomposer:include:end -->\n```\n\n`<!-- mdcomposer:embed:start -->`\n\nText <!-- mdcomposer:include:start --> followed by prose.\nText <!-- mdcomposer:include:end --> followed by prose.\n\n<!-- mdcomposer:include:start --> followed by prose.\n<!-- mdcomposer:include:end --> followed by prose.\n\n    <!-- mdcomposer:embed:start -->\n\n<!-- mdcomposer:nav:start -->\nNavigation.\n<!-- mdcomposer:nav:end -->\n';
  assert.deepEqual(api.inspectImportRegions(contents),{regions:[],diagnostics:[]});
});

test('import region inspection returns no partial identities when recognized standalone markers are malformed',()=>{
  const valid='<!-- mdcomposer:include:start -->\nValid.\n<!-- mdcomposer:include:end -->\n\n';
  for(const malformed of ['<!-- mdcomposer:include:start -->\nUnclosed.\n','<!-- mdcomposer:embed:end -->\n','<!-- mdcomposer:include:start -->\n<!-- mdcomposer:embed:end -->\n','<!-- mdcomposer:include:start -->\n<!-- mdcomposer:embed:start -->\n<!-- mdcomposer:embed:end -->\n<!-- mdcomposer:include:end -->\n','<!-- mdcomposer:include:begin -->\n','<!-- mdcomposer:embed -->\n','<!-- mdcomposer:include:start\nUnclosed comment.\n','<!-- mdcomposer:include:start -->\n```md\n<!-- mdcomposer:include:end -->\n```\n','<!-- mdcomposer:include:start -->\nText <!-- mdcomposer:include:end --> prose.\n']) {
    const result=api.inspectImportRegions(valid+malformed);assert.deepEqual(result.regions,[],malformed);
    assert.ok(result.diagnostics.some(item=>item.severity==='error'),malformed);
  }
});

test('managed region reader leaves inline prose markers untouched and refuses malformed standalone import syntax',t=>{
  const authored='# Local\n\nText <!-- mdcomposer:include:start --> authored prose.\n\nKeep this.\n\nText <!-- mdcomposer:include:end --> authored prose.\n';
  const root=make({'local.md':authored});clean(t,root);
  const options={root,inputs:['local.md'],operations:['include']};const plan=api.planCompose(options);assertGood(plan);assert.equal(plan.changes.length,0);
  fs.writeFileSync(path.join(root,'host.md'),'# Host\n\n<!-- @include(./local.md) -->\n');
  const imported=api.planCompose({...options,inputs:['host.md']});assertGood(imported);
  const output=imported.changes.find(change=>change.path==='host.md').content;
  assert.match(output,/Keep this/);assert.match(output,/Text <!-- mdcomposer:include:end --> authored prose/);
  fs.writeFileSync(path.join(root,'local.md'),'# Local\n\n<!-- mdcomposer:include:begin -->\n');
  const malformed=api.planCompose(options);assert.ok(malformed.diagnostics.some(item=>/Malformed generated marker/.test(item.message)));
  assert.throws(()=>api.applyChanges(malformed),/errors/);
});

test('import region inspection is a pure read-only operation without repository IO',()=>{
  const methods=['readFileSync','writeFileSync','statSync','lstatSync','readdirSync'];const originals=new Map(methods.map(method=>[method,fs[method]]));
  try {
    for(const method of methods)fs[method]=()=>{throw new Error('Unexpected filesystem IO: '+method);};
    const result=api.inspectImportRegions('<!-- mdcomposer:include:start -->\nBody.\n<!-- mdcomposer:include:end -->');
    assert.deepEqual(result.diagnostics,[]);assert.equal(result.regions.length,1);
  } finally {for(const [method,original] of originals)fs[method]=original;}
});

test('import region inspection associates original standalone directive offsets and parsed target across whitespace only',()=>{
  const prefix='\uFEFF# Host \u{1F600}\r\n\r\n';const directive='  <!-- @include( ./source%20name.md ) -->';const gap='\r\n \r\n';
  const block='<!-- mdcomposer:include:start source="source%20name.md" -->\r\nPayload.\r\n<!-- mdcomposer:include:end -->';
  const result=api.inspectImportRegions(prefix+directive+gap+block+'\r\n');assert.deepEqual(result.diagnostics,[]);assert.equal(result.regions.length,1);
  assert.deepEqual(result.regions[0].directive,{start:prefix.length,end:prefix.length+directive.length,target:'./source%20name.md'});
  assert.equal(result.regions[0].sha256,api.sha256(block));
  const embedded='<!-- @embed(./source.md#details) -->\n'+block.replaceAll(':include:',':embed:');
  assert.equal(api.inspectImportRegions(embedded).regions[0].directive.target,'./source.md#details');
});

test('import region inspection omits directive association for orphans, wrong kinds, code and intervening authored prose',()=>{
  const block='<!-- mdcomposer:include:start -->\nPayload.\n<!-- mdcomposer:include:end -->';
  for(const prefix of ['', '<!-- @embed(./wrong.md) -->\n', '<!-- @include(./source.md) -->\nIntervening prose.\n', 'Text <!-- @include(./source.md) -->\n', '`<!-- @include(./source.md) -->`\n', '```md\n<!-- @include(./source.md) -->\n```\n', '    <!-- @include(./source.md) -->\n\n', '<!-- @include(./older.md) -->\n<!-- @embed(./nearest.md) -->\n']) {
    const result=api.inspectImportRegions(prefix+block);assert.deepEqual(result.diagnostics,[]);assert.equal(result.regions.length,1);assert.equal(result.regions[0].directive,undefined,prefix);
  }
  const previous='<!-- @include(./older.md) -->\n';const nearest='<!-- @include(./nearest.md) -->';
  const result=api.inspectImportRegions(previous+nearest+'\n'+block);assert.equal(result.regions[0].directive.target,'./nearest.md');assert.equal(result.regions[0].directive.start,previous.length);
});
test('downstream tools can rebundle the ESM export as CommonJS',t=>{
  const root=make({});clean(t,root);const output=path.join(root,'consumer.cjs');
  require('esbuild').buildSync({stdin:{contents:'import { parseMetadata } from "./dist/index.js"; console.log(parseMetadata("# A").hasMetadata);',resolveDir:path.resolve(__dirname,'..')},bundle:true,platform:'node',format:'cjs',outfile:output,logLevel:'silent'});
  const result=cp.spawnSync(process.execPath,[output],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'false');
});

test('public staging omits internal content and navigation without hiding forbidden links',t=>{
  const root=make({'docs/open.md':'---\naudience: public\n---\n# Open\n','docs/tasks/secret.md':'# Hidden title\nConfidential body\n'});
  clean(t,root);
  const options={root,inputs:['docs'],config:{roots:['docs'],audience:'public'},outputDir:'stage'};
  const plan=api.planCompose(options);
  assert.deepEqual(plan.diagnostics,[]);
  assert.deepEqual(plan.changes.map(change=>change.path).sort(),['stage/docs/index.md','stage/docs/open.md']);
  assert.doesNotMatch(JSON.stringify(plan.changes),/Hidden title|Confidential body|secret\.md/);
  assert.ok(!api.planCompose({...options,outputDir:undefined}).changes.some(change=>change.path.includes('secret')));
  fs.appendFileSync(path.join(root,'docs/open.md'),'[private](tasks/secret.md)\n');
  const refused=api.planCompose(options);
  assert.ok(refused.diagnostics.some(d=>/internal/.test(d.message)));
  assert.throws(()=>api.applyChanges(refused));
  assert.equal(fs.existsSync(path.join(root,'stage')),false);
});

test('explicit public projection refuses unowned or unrefreshed generated content before exposing changes',t=>{
  const header='---\naudience: public\n---\n# Public\n\n';
  const block=(kind,attrs='')=>'<!-- mdcomposer:'+kind+':start'+attrs+' -->\nPrivate payload\n<!-- mdcomposer:'+kind+':end -->\n';
  const directive='<!-- @include(./source.md) -->\n';
  const root=make({'docs/source.md':header+'Current body\n','docs/secret.md':'# Internal\n'});
  clean(t,root);
  const options={root,inputs:['docs'],config:{roots:['docs'],audience:'public'},outputDir:'stage'};
  for (const [body,operations] of [
    [block('include')], [directive+block('embed')], [directive+'Text\n'+block('include')],
    [directive+block('include',' source="docs/other.md"')],
    [directive+block('include'),['index']], [block('nav'),['metadata']],
    [block('index')], ['<!-- @include(./secret.md) -->\n'+block('include')],
    ['<!-- @embed(./source.md) -->\n'+block('embed'),['include']],
  ]) {
    fs.writeFileSync(path.join(root,'docs/page.md'),header+body);
    const before=snapshot(root);
    const plan=api.planCompose({...options,operations});
    assert.ok(plan.diagnostics.some(item=>item.severity==='error'),body);
    assert.deepEqual(plan.changes,[],body);
    assert.throws(()=>api.applyChanges(plan));
    assert.deepEqual(snapshot(root),before);
  }
  fs.writeFileSync(path.join(root,'docs/page.md'),header+directive+block('include',' source="docs/source.md"'));
  const valid=api.planCompose(options);assertGood(valid);
  assert.match(valid.changes.find(change=>change.path==='stage/docs/page.md').content,/Current body/);
  assert.doesNotMatch(JSON.stringify(valid.changes),/Private payload/);
  const partial=api.planCompose({...options,config:{...options.config,audience:'all'},operations:['metadata']});
  assertGood(partial);
  assert.match(JSON.stringify(partial.changes),/Private payload/);
});

test('explicit in-place selection leaves excluded import destinations untouched',t=>{
  const root=make({'docs/page.md':'---\naudience: public\n---\n# Public\n',
    'docs/private.md':'# Private\n\n<!-- @include(./source.md) -->\n','docs/source.md':'# Source\n'});
  clean(t,root);
  const before=snapshot(root);
  const plan=api.planCompose({root,inputs:['docs'],config:{audience:'public'},operations:['include']});
  assertGood(plan);assert.deepEqual(plan.changes,[]);api.applyChanges(plan);
  assert.deepEqual(snapshot(root),before);
});

test('public index discovered outside explicit inputs cannot retain an orphaned import',t=>{
  const header='---\naudience: public\n---\n# Public\n\n';
  const root=make({'docs/page.md':header,'docs/index.md':header+'<!-- mdcomposer:embed:start -->\nPrivate payload\n<!-- mdcomposer:embed:end -->\n<!-- mdcomposer:index:start -->\n<!-- mdcomposer:index:end -->\n'});
  clean(t,root);
  const plan=api.planCompose({root,inputs:['docs/page.md'],config:{roots:['docs'],audience:'public'},outputDir:'stage'});
  assert.ok(plan.diagnostics.some(item=>item.severity==='error'));
  assert.deepEqual(plan.changes,[]);
});

const cliProject = t => {
  const root = make({'page.md':'<!-- @embed(child.md) -->','child.md':'# Child','keep/bytes.bin':Buffer.from([0,255,128])});
  clean(t, root);
  const tree = () => Object.fromEntries(fs.readdirSync(root, {recursive:true}).sort().map(name => {
    const file = path.join(root, name);
    return [name, fs.statSync(file).isDirectory() ? null : fs.readFileSync(file)];
  }));
  const run = (...args) => cp.spawnSync(process.execPath, [cli,...args], {cwd:root,encoding:'utf8'});
  const refuse = (status, args, json = true) => {
    const before = tree();
    const result = run(...args, ...(json ? ['--json'] : []));
    assert.deepEqual(tree(), before, args.join(' '));
    assert.equal(result.status, status, args.join(' ') + result.stdout + result.stderr);
    if (json) {
      assert.equal(result.stderr, '');
      const diagnostic = JSON.parse(result.stdout).diagnostics[0];
      assert.equal(diagnostic.severity, 'error');
      assert.ok(diagnostic.message);
      if (status === 2) assert.equal(diagnostic.ruleId, 'arguments');
    } else {
      assert.equal(result.stdout, '');
      assert.ok(result.stderr.trim());
    }
  };
  const ok = (...args) => {
    const result = run(...args,'--json');
    assert.equal(result.status,0,result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  };
  return {root, tree, run, refuse, ok};
};

test('saved plans preflight the entire output tree before creating any directory', t => {
  const {root,refuse} = cliProject(t);
  const select = ['--root','.','--input','page.md'];
  const targets = ['stage/page.md','stage','stage/./page.md','stage/page.md/p.json','page.md','child.md','keep','keep/bytes.bin/p.json'];
  if (process.platform === 'win32') targets.push('stage/page.MD','invalid/?.json','stage./page.md');
  for (const command of ['plan','embed']) {
    for (const target of targets) refuse(1,[command,...select,'--out','stage','--output-plan',target]);
  }
  refuse(1,['embed',...select,'--out','stage','--output-plan','stage/page.md'],false);
  refuse(1,['embed',...select,'--out','stage','--output-plan','stage/page.md','-n']);
  for (const command of ['plan','compose','index']) refuse(1,[command,...select,'--output-plan','index.md']);
  fs.mkdirSync(path.join(root,'stage','page.md'),{recursive:true});
  for (const command of ['plan','embed']) refuse(1,[command,...select,'--out','stage','--output-plan','new/plan.json']);
});

test('distinct saved plans remain reusable and apply checks stale sources and destinations', t => {
  const {root,tree,ok,refuse} = cliProject(t);
  const args = ['--root=.','--input=page.md','--out=stage','--output-plan=stage/review.json'];
  const before = tree();
  const plan = ok('plan',...args,'-n');
  assert.deepEqual(tree(),before);
  assert.deepEqual(ok('plan',...args),plan);
  const saved = tree();
  assert.deepEqual(ok('plan',...args),plan);
  assert.deepEqual(tree(),saved);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'stage/review.json'),'utf8')),plan);
  const apply = ['apply','--plan','stage/review.json'];
  const child = path.join(root,'child.md');
  fs.writeFileSync(child,'# Changed');
  refuse(1,apply);
  fs.writeFileSync(child,'# Child');
  ok(...apply);
  assert.match(fs.readFileSync(path.join(root,'stage/page.md'),'utf8'),/# Child/);
  refuse(1,apply);
  refuse(1,['embed',...args]);
  ok('embed','--root','.','--input','page.md','--output-plan','review/changes.json');
  assert.match(fs.readFileSync(path.join(root,'page.md'),'utf8'),/# Child/);
  assert.ok(fs.existsSync(path.join(root,'review/changes.json')));
});

test('only exact option spellings are accepted before writes', t => {
  const {tree,run,refuse,ok} = cliProject(t);
  const cmd = ['embed','--root','.'];
  for (const bad of [['-ninput','page.md'],['-xinput=page.md'],['-nh'],['-n=1'],['--input'],['--out','-n'],['--out='],['--root=.'],['-n','--dry-run'],['--json']]) {
    refuse(2,[...cmd,...bad]);
  }
  refuse(2,[...cmd,'-ninput','page.md'],false);
  const before = tree();
  assert.match(run('-h').stdout,/--output-plan/);
  assert.ok(ok(...cmd,'--input=page.md','--input','child.md','-n').changes.length);
  assert.deepEqual(tree(),before);
});

test('command options must affect the selected operation before configuration is read', t => {
  const {refuse,ok,tree} = cliProject(t);
  const select = ['--root','.','--input','page.md'];
  for (const command of ['embed','include','lint']) refuse(2,[command,...select,'--format','frontmatter']);
  for (const args of [
    ['compose','--refresh'],['index','--private','owner/repo'],['plan','--plan','p'],
    ['metadata','init','--format','unknown'],['lint','--audience','public'],['lint','-n'],
    ['apply','--plan','p','--config','missing'],['acquire','--config','missing','--input','page.md'],
    ['bundle','--config','missing','--out','b','--format','comment'],['verify-bundle','-n'],
    ['transform','--config','missing','--out','b','--input','a','--input','c'],
    ['export-skill','--output','skill']
  ]) refuse(2,[...args,'--root','.']);
  refuse(2,['export-skill','--output','skill','--format','comment']);
  refuse(2,['embed',...select,'--format','frontmatter'],false);
  const before = tree();
  for (const args of [['compose'],['index'],['plan'],['metadata','init']]) {
    const preview = ok(...args,...select,'--format=frontmatter','-n');
    const name = args[0] === 'metadata' ? 'page.md' : 'index.md';
    assert.match(preview.changes.find(change => change.path === name).content,/^---\r?\n/);
    assert.deepEqual(tree(),before);
  }
});

test('image-only headings fall back to the filename for inferred titles', t => {
  const root = make({'api-guide.md':'# ![API Guide](abc.png)\n','abc.png':'image'});
  clean(t,root);
  const plan = api.planCompose({root,operations:['metadata']});
  assertGood(plan);
  assert.match(plan.changes[0].content,/title: api guide/);
});
