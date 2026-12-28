#!/usr/bin/env node
import { CompositionError, LocatedError } from './source-trace.util.js';
import { transformBundle } from './destination.service.js';
import fs from 'node:fs';
import { bundleDocuments, readBundle } from './bundle.service.js';
import path from 'node:path';
import { applyChanges, lintDocuments, planAcquisition, planCompose, validateMetadata } from './index.js';
import { markdownFiles, preflightChanges, safeRoot, safePath, sha256 } from './filesystem.util.js';
import type { ComposerConfig, ComposePlan, Diagnostic, Operation } from './composer.types.js';

const help = `mdcomposer — portable Markdown tooling

Usage: mdcomposer <command> [options]

Commands:
  bundle                   Build public docs with --config FILE --out DIR.
  verify-bundle            Verify a standalone bundle at --root DIR offline.
  acquire --config FILE    Fetch configured Markdown sources and lock revisions.
  compose                  Expand imports, generate indexes/navigation, validate.
  index                    Generate directory indexes, navigation and configured page TOCs.
  include                  Expand whole-document @include directives.
  embed                    Expand @embed directives, selecting #heading or #excerpt:name.
  lint [links|metadata|all] Read-only link, heading, audience and metadata checks.
  metadata init            Add missing metadata blocks with draft defaults.
  plan                     Print a JSON composition plan. Only --output-plan writes.
  apply --plan FILE        Apply a previously reviewed JSON plan.
  transform                Rewrite a verified --input DIR with --config FILE --out DIR.
  export-skill --output DIR  Export a standalone skill with bundled CLI.

Options:
  --refresh                Re-resolve configured sources during acquire.
  --private OWNER/REPO     Use MDCOMPOSER_GITHUB_TOKEN for that repo on acquire.
  --root PATH              Required except on apply (optional) and export-skill (omit).
  --input PATH             Relative file/directory/glob; repeat to select inputs.
  --config FILE            Command-specific JSON settings. Prefer a file under --root.
  --out DIR                Stage generated Markdown under a relative directory.
  --output-plan FILE       Save a plan separate from inputs and Markdown targets.
  --format comment|frontmatter  For metadata init, index, compose and plan.
  --audience all|public|internal  Select documents, indexes and navigation for output.
  --dry-run, -n            Preview writes. With apply, display the saved plan.
  --json                   Emit structured JSON results and diagnostics.
  --help, -h               Show this help without operating on documents.

compose, index, include, embed, metadata init and plan accept --input (repeatable),
--config, --out, --output-plan and --audience. Lint accepts --input and --config.
Lint and verify-bundle are read-only and do not accept --dry-run. Use --key=value
or --key value. Only -n and -h have short forms. All commands accept --json.
Exit codes: 0 success, 1 validation/refusal, 2 invalid arguments.
Only acquire can use the network, including during preview. No command installs
packages, executes target code or operates Git. Runtime: Node 20.19+.
`;

class ArgumentError extends Error {}
const parseOptions = (args: string[]): { values: Record<string, string>; inputs: string[]; flags: Set<string>; positional: string[] } => {
  const values: Record<string, string> = {};
  const inputs: string[] = [];
  const flags = new Set<string>();
  const positional: string[] = [];
  const allowedValues = new Set(['root', 'input', 'config', 'out', 'output-plan', 'format', 'audience', 'output', 'plan', 'private']);
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (['--json', '--dry-run', '-n', '--refresh'].includes(argument)) {
      const flag = argument === '-n' ? '--dry-run' : argument;
      if (flags.has(flag)) throw new ArgumentError(`Duplicate option ${flag}`);
      flags.add(flag);
      continue;
    }
    if (!argument.startsWith('-')) { positional.push(argument); continue; }
    if (!argument.startsWith('--')) throw new ArgumentError(`Unknown option: ${argument}`);
    const equal = argument.indexOf('=');
    const key = argument.slice(2, equal < 0 ? undefined : equal);
    if (!allowedValues.has(key)) throw new ArgumentError(`Unknown option: ${argument}`);
    const value = equal < 0 ? args[++index] : argument.slice(equal + 1);
    if (!value || value.startsWith('--') || (equal < 0 && value.startsWith('-'))) throw new ArgumentError(`Missing value for --${key}`);
    if (Object.hasOwn(values, key)) throw new ArgumentError(`Duplicate option --${key}`);
    if (key === 'input') inputs.push(value); else values[key] = value;
  }
  return { values, inputs, flags, positional };
};

const authoring = ['input', 'config', 'out', 'output-plan', 'audience'];
const withMetadata = [...authoring, 'format'];
const commands: Record<string, { required: string[]; optional?: string[] }> = {
  compose: { required: ['root'], optional: withMetadata },
  plan: { required: ['root'], optional: withMetadata },
  index: { required: ['root'], optional: withMetadata },
  metadata: { required: ['root'], optional: withMetadata },
  include: { required: ['root'], optional: authoring },
  embed: { required: ['root'], optional: authoring },
  lint: { required: ['root'], optional: ['input', 'config'] },
  apply: { required: ['plan'], optional: ['root'] },
  acquire: { required: ['root', 'config'], optional: ['private'] },
  bundle: { required: ['root', 'config', 'out'] },
  'verify-bundle': { required: ['root'] },
  transform: { required: ['root', 'input', 'config', 'out'] },
  'export-skill': { required: ['output'] },
};

const validateOptions = (command: string, { values, inputs, flags, positional }: ReturnType<typeof parseOptions>): void => {
  if (!Object.hasOwn(commands, command)) throw new ArgumentError(`Unknown command: ${command}`);
  const { required, optional = [] } = commands[command];
  const supplied = [...Object.keys(values), ...(inputs.length ? ['input'] : [])];
  for (const name of supplied) {
    if (!required.includes(name) && !optional.includes(name)) throw new ArgumentError(`--${name} is not supported by ${command}.`);
  }
  for (const name of required) {
    if (!supplied.includes(name)) throw new ArgumentError(`${command} requires --${name}.`);
  }
  if (command === 'transform' && inputs.length !== 1) throw new ArgumentError('Transform requires exactly one --input DIR.');
  if (flags.has('--refresh') && command !== 'acquire') throw new ArgumentError('--refresh requires acquire.');
  if (flags.has('--dry-run') && ['lint', 'verify-bundle'].includes(command)) throw new ArgumentError(`${command} is read-only. Omit --dry-run.`);
  if (values.format && !['comment', 'frontmatter'].includes(values.format)) throw new ArgumentError('Format must be comment or frontmatter.');
  if (values.audience && !['all', 'public', 'internal'].includes(values.audience)) throw new ArgumentError('Audience must be all, public or internal.');
  if (command === 'metadata') {
    if (positional.length !== 1 || positional[0] !== 'init') throw new ArgumentError('Use metadata init.');
  } else if (command === 'lint') {
    if (positional.length > 1 || !['links', 'metadata', 'all'].includes(positional[0] ?? 'all')) throw new ArgumentError('Lint target must be links, metadata or all.');
  } else if (positional.length) throw new ArgumentError(`Unexpected argument: ${positional[0]}`);
};

const exportSkill = (output: string, dryRun: boolean): ComposePlan => {
  const packageRoot = path.resolve(__dirname, '..');
  const source = path.join(packageRoot, 'skills', 'mdcomposer');
  if (!fs.existsSync(path.join(source, 'SKILL.md'))) throw new Error('Export from the installed npm package or source checkout; the standalone skill is already an export.');
  const destination = path.resolve(output);
  let existingParent = destination;
  while (!fs.existsSync(existingParent)) existingParent = path.dirname(existingParent);
  const root = safeRoot(existingParent);
  const planned: Record<string, string> = {};
  const metadata = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  planned['SKILL.md'] = fs.readFileSync(safePath(packageRoot, 'skills/mdcomposer/SKILL.md'), 'utf8');
  for (const file of metadata.files as string[]) {
    if (/^docs\/public\/[a-z.-]+\.md$/.test(file)) {
      planned['references/' + path.basename(file)] = fs.readFileSync(safePath(packageRoot, file), 'utf8');
    }
  }
  planned['scripts/mdcomposer.cli.cjs'] = fs.readFileSync(path.join(packageRoot, 'dist/mdcomposer.cli.cjs'), 'utf8');
  const notices = path.join(packageRoot, 'dist/mdcomposer.cli.cjs.LEGAL.txt');
  if (fs.existsSync(notices)) planned['scripts/mdcomposer.cli.cjs.LEGAL.txt'] = fs.readFileSync(notices, 'utf8');
  const thirdParty = path.join(packageRoot, 'dist/THIRD-PARTY-NOTICES.txt');
  if (fs.existsSync(thirdParty)) planned['scripts/THIRD-PARTY-NOTICES.txt'] = fs.readFileSync(thirdParty, 'utf8');
  planned.LICENSE = fs.readFileSync(path.join(packageRoot, 'LICENSE'), 'utf8');
  planned['assets/manifest.json'] = JSON.stringify({ package: '@worklogiq/mdcomposer', version: metadata.version, files: Object.fromEntries(Object.entries(planned).map(([file, content]) => [file.replace(/\\/g, '/'), sha256(content)])) }, null, 2) + '\n';
  const plan: ComposePlan = { format: 1, root, sources: {}, changes: [], diagnostics: [], operations: [] };
  for (const [relative, content] of Object.entries(planned)) {
    const file = path.relative(root, path.join(destination, relative)).replace(/\\/g, '/');
    const target = safePath(root, file);
    if (fs.existsSync(target)) {
      if (!fs.statSync(target).isFile() || fs.readFileSync(target, 'utf8') !== content) throw new Error(`Export conflict: ${file}`);
    } else plan.changes.push({ path: file, beforeHash: null, content });
  }
  if (!dryRun) applyChanges(plan);
  return plan;
};

const display = (value: unknown, json: boolean): void => {
  if (json) { console.log(JSON.stringify(value, null, 2)); return; }
  const result = value as { diagnostics?: Diagnostic[]; changes?: unknown[]; ok?: boolean; changed?: string[] };
  for (const diagnostic of result.diagnostics ?? []) {
    const position = [diagnostic.path, diagnostic.line, diagnostic.column].filter(value => value !== undefined).join(':');
    console.log(diagnostic.severity.toUpperCase() + ' ' + position + ' [' + diagnostic.ruleId + '] ' + diagnostic.message);
    for (const site of diagnostic.inclusionChain ?? []) console.log('  included from ' + [site.path, site.line, site.column].join(':'));
  }
  console.log(result.changes ? `${result.changes.length} planned file change(s).` : result.changed ? `${result.changed.length} file(s) changed.` : result.ok ? 'Markdown checks passed.' : 'Markdown checks failed.');
};

const main = async (): Promise<void> => {
  const args = process.argv.slice(2);
  if (!args.length || args.includes('--help') || args.includes('-h')) { console.log(help); return; }
  const json = args.includes('--json');
  try {
    const command = args.shift()!;
    const options = parseOptions(args);
    validateOptions(command, options);
    const { values, inputs, flags, positional } = options;
    const dryRun = flags.has('--dry-run');
    if (command === 'export-skill') {
      display(exportSkill(values.output, dryRun), json); return;
    }
    if (command === 'transform') {
      const root = safeRoot(values.root);
      const config = JSON.parse(fs.readFileSync(safePath(root, values.config), 'utf8'));
      const result = transformBundle({ root, inputDir: inputs[0], config, outputDir: values.out, dryRun });
      if (dryRun && !json) {
        for (const item of result.rewrites) console.log(item.path + ':' + item.line + ' ' + item.from + ' -> ' + item.to);
      }
      display(dryRun ? { ...result, changes: result.changed } : result, json);
      return;
    }
    if (command === 'apply') {
      const plan = JSON.parse(fs.readFileSync(values.plan, 'utf8')) as ComposePlan;
      if (values.root && path.resolve(values.root) !== plan.root) throw new Error('Plan root does not match --root.');
      if (dryRun) display(plan, json); else display(applyChanges(plan), json);
      return;
    }
    if (command === 'bundle' || command === 'verify-bundle') {
      if (command === 'verify-bundle') {
        display({ok: true, manifest: readBundle(values.root).manifest}, json);
        return;
      }
      const root = safeRoot(values.root);
      const config = JSON.parse(fs.readFileSync(safePath(root, values.config), 'utf8'));
      const { manifest, changed } = bundleDocuments({ root, config, outputDir: values.out, dryRun });
      display(dryRun ? { manifest, changes: changed } : { manifest, changed }, json);
      return;
    }
    const root = safeRoot(values.root);
    const config: ComposerConfig = values.config ? JSON.parse(fs.readFileSync(path.resolve(root, values.config), 'utf8')) : {};
    if (command === 'acquire') {
      const githubAuth = values.private ? { repository: values.private, token: process.env.MDCOMPOSER_GITHUB_TOKEN ?? '' } : undefined;
      const plan = await planAcquisition({ root, sources: config.sources ?? {}, refresh: flags.has('--refresh'), githubAuth });
      display(dryRun ? { changes: plan.changes.map(({ path, content }) => ({ path, sha256: sha256(content) })) } : applyChanges(plan), json);
      return;
    }
    if (values.format) config.metadataFormat = values.format as 'comment' | 'frontmatter';
    if (values.audience) config.audience = values.audience as ComposerConfig['audience'];
    if (command === 'lint') {
      const check = positional[0] ?? 'all';
      const diagnostics = check === 'metadata' ? markdownFiles(root, inputs.length ? inputs : undefined, config).flatMap(file => validateMetadata(fs.readFileSync(safePath(root, file), 'utf8'), config.requiredMetadata).map(diagnostic => ({ ...diagnostic, path: file }))) : lintDocuments({ root, inputs: inputs.length ? inputs : undefined, config: check === 'links' ? { ...config, requiredMetadata: [] } : config }).diagnostics;
      const result = { ok: !diagnostics.some(diagnostic => diagnostic.severity === 'error'), diagnostics };
      display(result, json); if (!result.ok) process.exitCode = 1; return;
    }
    const operations: Operation[] = command === 'metadata' ? ['metadata'] : ['compose', 'plan'].includes(command) ? ['include', 'embed', 'index'] : [command as Operation];
    const plan = planCompose({ root, inputs: inputs.length ? inputs : undefined, config, operations, outputDir: values.out });
    const failed = plan.diagnostics.some(item => item.severity === 'error');
    const save = values['output-plan'];
    let writes = plan;
    if (save && !failed) {
      const target = safePath(root, save);
      const content = JSON.stringify(plan, null, 2) + '\n';
      const identical = fs.existsSync(target) && fs.statSync(target).isFile() && fs.readFileSync(target).equals(Buffer.from(content));
      // Keep the JSON out of its own payload, but validate both destinations together.
      const saved = { path: save, beforeHash: null, content };
      if (!identical) writes = { ...plan, changes: [...plan.changes, saved] };
      if (dryRun || command === 'plan') {
        preflightChanges(writes);
        if (!dryRun && !identical) applyChanges({ ...plan, changes: [saved] });
      }
    }
    if (dryRun || command === 'plan' || failed) display(plan, json || command === 'plan');
    else display({ ...applyChanges(writes), diagnostics: plan.diagnostics }, json);
    if (failed) process.exitCode = 1;
  } catch (error) {
    if (json) console.log(JSON.stringify({ ok: false, diagnostics: error instanceof CompositionError ? error.diagnostics : [{ ruleId: error instanceof ArgumentError ? 'arguments' : 'refusal', severity: 'error', ...(error instanceof LocatedError ? error.location : {}), message: (error as Error).message }] }, null, 2));
    else console.error((error as Error).message);
    process.exitCode = error instanceof ArgumentError ? 2 : 1;
  }
};
void main();
