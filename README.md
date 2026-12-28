# mdcomposer

Keep setup instructions in one Markdown file and reuse them in a README, a handbook and an offline guide. Refresh the selected passage when it changes. Your surrounding prose stays editable.

## Try it in a project

Use Node.js 20.19 or later. The CLI and TypeScript library run independently of any application framework. Only explicit source acquisition uses the network.

For a reviewed local archive, substitute its absolute path in the first command. Once [registry publication](https://github.com/worklogiq/mdcomposer/issues/2) is verified, you can install with `npm install --save-dev @worklogiq/mdcomposer@0.2.0` instead.

```sh
npm install --save-dev /path/to/worklogiq-mdcomposer-0.2.0.tgz
npm exec --offline -- mdcomposer --help
```

In a scratch project, create `setup.md` with two sections.

```md
## Requirements

Install Node.js 20.19 or later.

## Build

Run the project build.
```

Create `quickstart.md` alongside it.

```md
# Quick start

<!-- @embed(./setup.md#requirements) -->

Continue with the tutorial.
```

Preview the proposed file in `changes[].content`. Check the selected path, generated region and diagnostics before writing.

```sh
npm exec --offline -- mdcomposer embed --root . --input quickstart.md --dry-run --json
npm exec --offline -- mdcomposer embed --root . --input quickstart.md
npm exec --offline -- mdcomposer lint --root . --input quickstart.md
```

Only the Requirements section appears below the directive. The tutorial sentence remains. Change the installation sentence in `setup.md` and rerun the embed command. Edit shared content in its source because refresh replaces the generated region. If selection fails, check the path relative to the importing page and the source heading slug. Use a [named excerpt](docs/public/composition.guide.md#named-excerpts) if the heading will change.

For an existing repository, start with one explicit input and a preview. The broader `compose` command also manages indexes and navigation. Use `--out DIR` for a separate Markdown stage. No postinstall hooks run.

## Canonical documentation

Start with the [public documentation](docs/public/index.md) for a walkthrough and publication options.

- [Composition and configuration](docs/public/composition.guide.md)
- [Proposed 0.2.0 release notes](docs/public/changelog.overview.md)
- [Preparing a distributable document](docs/public/composition.guide.md#prepare-a-distributable-document)
- [Extraction provenance and verification boundaries](https://github.com/worklogiq/mdcomposer/blob/main/docs/internal/dev/mdcomposer-provenance.overview.md)
- [Agent skill](skills/mdcomposer/SKILL.md)
- [MIT license](LICENSE)

## Library

Save as `preview.mjs` beside the example files and run `node preview.mjs`. Pass `--apply` to write after reviewing the preview.

```js
import { planCompose, applyChanges } from '@worklogiq/mdcomposer';

const plan = planCompose({ root: '.', inputs: ['quickstart.md'], operations: ['embed'] });
console.log(plan.diagnostics, plan.changes);
if (plan.diagnostics.some(item => item.severity === 'error')) process.exitCode = 1;
else if (process.argv.includes('--apply')) applyChanges(plan);
```

CommonJS `require('@worklogiq/mdcomposer')` exposes the same API. Both builds bundle parser dependencies. TypeScript consumers should use NodeNext module resolution and install compatible Node types (`@types/node`). Type declarations describe the configuration, diagnostics, and serializable plan. `parseMetadata`, `validateMetadata`, `extractMarkdownLinks`, `rebaseMarkdownLinks`, `headings`, `headingSlugs`, `splitLink`, `decodePath`, and `externalLink` are also exported.

`applyChanges` preflights every destination and source hash before writing. A validation failure leaves all files unchanged. An operating-system failure during writes may leave a partially applied plan; this library does not promise transactional rollback.

## Standalone skill

```sh
npm exec --offline -- mdcomposer export-skill --output ./portable-skill --dry-run --json
npm exec --offline -- mdcomposer export-skill --output ./portable-skill
```

The export contains the skill, references, bundled CLI, provenance manifest and licenses. It works after relocation without this checkout, npm installation, or network access. It still requires a compatible Node runtime. Place it in your agent's supported skill directory; exporting does not change agent settings.

## Contributing

Use Node 24 for development. CI exercises Node 20, 22, 24 and 26 on Windows and Linux. From a source checkout, run `npm ci`, `npm run check` and `node dist/mdcomposer.cli.cjs --help`. Run `npm pack` to prepare a local archive. Base contributions on `main`. The original `develop` branch remains for history.

Use a branch and preserve behavior with independently meaningful fixtures. Update command help and owning documentation with interface changes. Run `npm run check` and inspect `npm pack --dry-run`. Do not edit generated distributions as source. Report the scope of actual checks rather than claiming semantic or agent compliance from file/link validation.

## Source checkout

Use [the documentation map](docs/README.md) for the composition contract and maintenance decisions. Follow `src/README.md` to extend the parser or planner, `scripts/README.md` to diagnose builds and `tests/README.md` to qualify the shipped entry points. These contributor paths describe the source checkout. Installed consumers use the library or CLI above.
