const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const cp=require('node:child_process');
const test=require('node:test');
const root=path.resolve(__dirname,'..');
const cli=path.join(root,'dist/mdcomposer.cli.cjs');
const temporary=t=>{const directory=fs.mkdtempSync(path.join(os.tmpdir(),'mdcomposer-distribution-'));t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));return directory;};
const run=(args,options={})=>cp.spawnSync(process.execPath,args,{encoding:'utf8',...options});

test('skill export previews without creation and runs after relocation without source or npm',t=>{
  const directory=temporary(t);const output=path.join(directory,'original');
  const preview=run([cli,'export-skill','--output',output,'--dry-run','--json']);assert.equal(preview.status,0,preview.stderr);assert.equal(fs.existsSync(output),false);
  const exported=run([cli,'export-skill','--output',output,'--json']);assert.equal(exported.status,0,exported.stderr);
  const relocated=path.join(directory,'moved');fs.renameSync(output,relocated);
  const project=path.join(directory,'project');fs.mkdirSync(project);fs.writeFileSync(path.join(project,'a.md'),'# A\n');
  const result=run([path.join(relocated,'scripts/mdcomposer.cli.cjs'),'compose','--root',project,'--json'],{cwd:directory});assert.equal(result.status,0,result.stderr);assert.ok(fs.existsSync(path.join(project,'index.md')));
  const authored='# Local  \r\n\r\n<!-- @include(./shared.md) -->\r\n\r\nAuthored.  \r\n';
  fs.writeFileSync(path.join(project,'local.md'),authored);fs.writeFileSync(path.join(project,'shared.md'),'# Shared\nInherited.\n');
  const composed=run([path.join(relocated,'scripts/mdcomposer.cli.cjs'),'include','--root',project,'--input','local.md','--json'],{cwd:directory});assert.equal(composed.status,0,composed.stderr);
  assert.equal(fs.readFileSync(path.join(project,'local.md'),'utf8').replace(/\r\n<!-- mdcomposer:include:start[^]*?<!-- mdcomposer:include:end -->/,''),authored);
  assert.ok(fs.existsSync(path.join(relocated,'LICENSE')));assert.ok(fs.existsSync(path.join(relocated,'assets/manifest.json')));
  const manifest=JSON.parse(fs.readFileSync(path.join(relocated,'assets/manifest.json'),'utf8'));assert.equal(manifest.package,'@worklogiq/mdcomposer');
  assert.equal(manifest.version,require('../package.json').version);
  const again=run([path.join(relocated,'scripts/mdcomposer.cli.cjs'),'export-skill','--output',path.join(directory,'another')]);assert.equal(again.status,1);assert.match(again.stderr,/already an export/);
});
test('skill export refuses every change if one destination conflicts',t=>{
  const directory=temporary(t);const output=path.join(directory,'skill');fs.mkdirSync(output);fs.writeFileSync(path.join(output,'SKILL.md'),'User content');
  const result=run([cli,'export-skill','--output',output]);assert.equal(result.status,1);assert.match(result.stderr,/conflict/);
  assert.deepEqual(fs.readdirSync(output),['SKILL.md']);assert.equal(fs.readFileSync(path.join(output,'SKILL.md'),'utf8'),'User content');
});
test('packed package installs offline and exposes both library formats and CLI',t=>{
  const directory=temporary(t);const npm=process.env.npm_execpath;
  assert.ok(npm,'Run distribution tests through npm test so npm_execpath is available.');
  const receipt=process.env.MDCOMPOSER_PACK_RECEIPT;
  const packed=receipt ? {status:0,stdout:fs.readFileSync(receipt,'utf8')} :
    run([npm,'pack','--ignore-scripts','--json','--pack-destination',directory],{cwd:root});
  assert.equal(packed.status,0,packed.stderr);
  const [metadata]=JSON.parse(packed.stdout);
  assert.equal(metadata.name,'@worklogiq/mdcomposer');
  assert.equal(metadata.version,require('../package.json').version);
  assert.equal(path.basename(metadata.filename),metadata.filename);
  const archive=path.resolve(receipt ? path.dirname(receipt) : directory,metadata.filename);
  assert.equal('sha512-'+require('node:crypto').createHash('sha512').update(fs.readFileSync(archive)).digest('base64'),metadata.integrity);
  assert.ok(metadata.files.some(item=>item.path==='dist/index.cjs'));assert.ok(metadata.files.some(item=>item.path==='skills/mdcomposer/SKILL.md'));
  const paths = new Set(metadata.files.map(file => file.path));
  for (const entry of ['README.md', 'docs/README.md', 'skills/mdcomposer/references/composition.guide.md'])
    assert.ok(paths.has(entry), 'Missing consumer entry: ' + entry);
  for (const local of ['src/README.md', 'tests/README.md', 'scripts/README.md'])
    assert.ok(!paths.has(local), 'Checkout-only guide in package: ' + local);
  assert.equal(metadata.files.some(item=>item.path.startsWith('node_modules/')),false);
  const consumer=path.join(directory,'consumer');fs.mkdirSync(consumer);fs.writeFileSync(path.join(consumer,'package.json'),'{}\n');
  const installed=run([npm,'install','--ignore-scripts','--offline','--no-audit','--no-fund',archive],{cwd:consumer});assert.equal(installed.status,0,installed.stderr);
  const shim=run([npm,'exec','--offline','--yes=false','--','mdcomposer','--help'],{cwd:consumer});
  assert.equal(shim.status,0,shim.stderr);
  assert.match(shim.stdout,/verify-bundle/);
  for (const file of paths) assert.doesNotMatch(file, /\/\.mdcomposer\/|^(docs\/internal|\.github|\.stavel-config)|\.map$|\.npmrc/);
  const installedRoot=path.join(consumer,'node_modules/@worklogiq/mdcomposer');
  const approved=new Set(['dist/THIRD-PARTY-NOTICES.txt']);
  for (const file of paths) if (file.endsWith('.d.cts')) {
    assert.doesNotMatch(fs.readFileSync(path.join(installedRoot,file),'utf8'), /['"]\.\/[^'"]+\.js['"]/, file);
  }
  for (const entry of ['index.js','index.cjs','mdcomposer.cli.cjs']) {
    approved.add('dist/'+entry); approved.add('dist/'+entry+'.LEGAL.txt');
  }
  for (const entry of fs.readdirSync(path.join(root,'src')).filter(file=>file.endsWith('.ts'))) {
    for (const suffix of ['.d.ts','.d.cts']) approved.add('dist/'+entry.slice(0,-3)+suffix);
  }
  for (const file of paths) if (file.startsWith('dist/')) assert.ok(approved.has(file),'Unexpected packed output: '+file);
  const notices=fs.readFileSync(path.join(installedRoot,'dist/THIRD-PARTY-NOTICES.txt'),'utf8');
  for(const name of ['github-slugger','mdast-util-from-markdown','micromark','yaml']) assert.ok(notices.includes(name+'@'));
  assert.ok(!notices.includes('typescript@'));
  for (const [file,load] of [['use.mts',"import * as api from '@worklogiq/mdcomposer';"],['use.cts',"import api = require('@worklogiq/mdcomposer');"]]) {
    fs.writeFileSync(path.join(consumer,file),load+"\nconst plan: api.ComposePlan = api.planCompose({root: '.'}); if(plan.format !== 1) throw Error('plan');\n");
  }
  const compile=run([path.join(root,'node_modules/typescript/bin/tsc'),'--strict','--module','NodeNext','--target','ES2022',
    '--typeRoots',path.join(root,'node_modules/@types'),'--types','node','use.mts','use.cts'],{cwd:consumer});
  assert.equal(compile.status,0,compile.stdout+compile.stderr);
  for(const file of ['use.mjs','use.cjs']) {
    const result=run([file],{cwd:consumer});assert.equal(result.status,0,result.stderr);
  }
  const cjs=run(['-e','console.log(typeof require("@worklogiq/mdcomposer").planCompose)'],{cwd:consumer});assert.equal(cjs.status,0,cjs.stderr);assert.equal(cjs.stdout.trim(),'function');
  const esm=run(['--input-type=module','-e','import { lintDocuments } from "@worklogiq/mdcomposer"; console.log(typeof lintDocuments);'],{cwd:consumer});assert.equal(esm.status,0,esm.stderr);assert.equal(esm.stdout.trim(),'function');
  const dynamic = "import('@worklogiq/mdcomposer').then(api => console.log(typeof api.planCompose))";
  for (const args of [['-e',dynamic],['-']]) {
    const loaded = run(['--input-type=commonjs',...args],{cwd:consumer,input:dynamic});
    assert.equal(loaded.status,0,loaded.stderr);
    assert.equal(loaded.stdout.trim(),'function');
  }
  const help=run([path.join(consumer,'node_modules/@worklogiq/mdcomposer/dist/mdcomposer.cli.cjs'),'--help'],{cwd:consumer});assert.equal(help.status,0,help.stderr);assert.match(help.stdout,/whole-document/);
  const qualification=path.join(consumer,'qualify.cjs');
  fs.writeFileSync(qualification,`const assert=require('node:assert/strict');const fs=require('node:fs');const api=require('@worklogiq/mdcomposer');
const authored='# Local  \\r\\n\\r\\n<!-- @include(./source.md) -->\\r\\n\\r\\nAuthored.  \\r\\n';
fs.writeFileSync('local.md',authored);fs.writeFileSync('source.md','# Source\\n[Target](./other.md#details)\\n');fs.writeFileSync('other.md','# Other\\n\\n## Details\\n');fs.writeFileSync('canonical.md','# Canonical\\n\\n## Details\\n');
const options={root:process.cwd(),inputs:['local.md'],operations:['include'],targetMap:{'other.md':'canonical.md'}};
const plan=api.planCompose(options);assert.deepEqual(plan.diagnostics,[]);api.applyChanges(plan);
const output=fs.readFileSync('local.md','utf8');assert.match(output,/\\[Target\\]\\(\\.\\/canonical.md#details\\)/);assert.equal(output.replace(/\\r\\n<!-- mdcomposer:include:start[^]*?<!-- mdcomposer:include:end -->/,''),authored);assert.equal(api.planCompose(options).changes.length,0);
const inspected=api.inspectImportRegions(output);assert.deepEqual(inspected.diagnostics,[]);assert.equal(inspected.regions.length,1);const region=inspected.regions[0];assert.equal(region.sha256,api.sha256(output.slice(region.start,region.end)));assert.equal(region.directive.target,'./source.md');
`);
  const qualified=run([qualification],{cwd:consumer});assert.equal(qualified.status,0,qualified.stderr);
  // Exercise installed command paths with no reference to the source checkout.
  const bin=path.join(installedRoot,'dist/mdcomposer.cli.cjs');
  fs.writeFileSync(path.join(consumer,'bad.md'),'<!-- @include(./missing.md) -->');
  const invalid=run([bin,'plan','--root',consumer,'--input','bad.md','--output-plan','bad.json']);
  assert.equal(invalid.status,1);
  assert.ok(!fs.existsSync(path.join(consumer,'bad.json')));
  const invoke=(...args)=>{
    const result=run([bin,...args,'--json'],{cwd:consumer});
    assert.equal(result.status,0,result.stderr+result.stdout);
    return JSON.parse(result.stdout);
  };
  const exported=path.join(consumer,'portable-skill');
  invoke('export-skill','--output',exported);
  for (const guide of ['index.md','composition.guide.md','sources.guide.md','bundles.guide.md','destinations.guide.md','changelog.overview.md']) {
    assert.equal(fs.readFileSync(path.join(exported,'references',guide),'utf8'),fs.readFileSync(path.join(installedRoot,'docs/public',guide),'utf8'));
  }
  invoke('lint','--root',exported);
  const project=path.join(consumer,'manual');
  const docs=path.join(project,'docs/public');
  fs.mkdirSync(docs,{recursive:true});
  const put=(file,data)=>fs.writeFileSync(path.join(project,file),data);
  const header='---\naudience: public\n---\n';
  put('docs/public/start.md',header+'# Start\n\n<!-- @embed(./install.md#excerpt:steps) -->\n');
  put('docs/public/install.md',header+'# Install\n\n<!-- @excerpt(steps) -->\n## Setup\n\n[Read](./start.md#setup)\n<!-- @endexcerpt -->\n');
  put('config.json',JSON.stringify({product:'fixture',version:'1',revision:'verified',toc:true,documents:['start.md','install.md']}));
  const compose=['compose','--root',project,'--input','docs/public','--config','author.json'];
  put('author.json',JSON.stringify({roots:['docs/public'],toc:true}));
  assert.ok(invoke(...compose,'--dry-run').changes.length);
  invoke(...compose);
  assert.deepEqual(invoke(...compose).changed,[]);
  invoke('lint','--root',project,'--input','docs/public');
  const release=JSON.parse(fs.readFileSync(path.join(project,'config.json'),'utf8'));
  release.documents.unshift('index.md');
  put('config.json',JSON.stringify(release));
  invoke('bundle','--root',project,'--config','config.json','--out','v1');
  const start=fs.readFileSync(path.join(docs,'start.md'),'utf8');
  assert.ok(start.includes('source="docs/public/install.md"'));
  put('docs/public/start.md',start.replace('source="docs/public/', 'source="other/'));
  const rejected=run([bin,'bundle','--root',project,'--config','config.json','--out','other'],{cwd:consumer});
  assert.equal(rejected.status,1);
  assert.match(rejected.stderr,/does not match/);
  assert.ok(!fs.existsSync(path.join(project,'other')));
  fs.renameSync(docs,path.join(consumer,'unavailable'));
  const verified=invoke('verify-bundle','--root',path.join(project,'v1'));
  assert.ok(verified.manifest.documents.find(doc=>doc.path==='start.md').toc);
  put('site.json',JSON.stringify({kind:'static',base:'/v1/'}));
  invoke('transform','--root',project,'--input','v1','--config','site.json','--out','site');
  const page=fs.readFileSync(path.join(project,'site/start.md'),'utf8');
  assert.match(page,/## Setup/);
  assert.match(page,/\[Setup\]\(\/v1\/start\/#setup\)/);
  assert.doesNotMatch(page,/@embed|@excerpt/);
});
