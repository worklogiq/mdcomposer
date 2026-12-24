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
  const packed=run([npm,'pack','--ignore-scripts','--json','--pack-destination',directory],{cwd:root});assert.equal(packed.status,0,packed.stderr);
  const metadata=JSON.parse(packed.stdout)[0];assert.ok(metadata.files.some(item=>item.path==='dist/index.cjs'));assert.ok(metadata.files.some(item=>item.path==='skills/mdcomposer/SKILL.md'));
  const paths = new Set(metadata.files.map(file => file.path));
  for (const entry of ['README.md', 'docs/README.md', 'skills/mdcomposer/references/composition.guide.md'])
    assert.ok(paths.has(entry), 'Missing consumer entry: ' + entry);
  for (const local of ['src/README.md', 'tests/README.md', 'scripts/README.md'])
    assert.ok(!paths.has(local), 'Checkout-only guide in package: ' + local);
  assert.equal(metadata.files.some(item=>item.path.startsWith('node_modules/')),false);
  const consumer=path.join(directory,'consumer');fs.mkdirSync(consumer);fs.writeFileSync(path.join(consumer,'package.json'),'{}\n');
  const installed=run([npm,'install','--ignore-scripts','--offline','--no-audit','--no-fund',path.join(directory,metadata.filename)],{cwd:consumer});assert.equal(installed.status,0,installed.stderr);
  for (const file of paths) assert.doesNotMatch(file, /\/\.mdcomposer\/|^(docs\/internal|\.github|\.stavel-config)|\.map$|\.npmrc/);
  const approved=new Set(['dist/THIRD-PARTY-NOTICES.txt']);
  for (const entry of ['index.js','index.cjs','mdcomposer.cli.cjs']) {
    approved.add('dist/'+entry); approved.add('dist/'+entry+'.LEGAL.txt');
  }
  for (const entry of fs.readdirSync(path.join(root,'src')).filter(file=>file.endsWith('.ts'))) {
    for (const suffix of ['.d.ts','.d.cts']) approved.add('dist/'+entry.slice(0,-3)+suffix);
  }
  for (const file of paths) if (file.startsWith('dist/')) assert.ok(approved.has(file),'Unexpected packed output: '+file);
  const installedRoot=path.join(consumer,'node_modules/@worklogiq/mdcomposer');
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
});
