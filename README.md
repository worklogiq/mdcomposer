# mdcomposer

Portable Markdown composition and validation, extracted from MenuLogiq and maintained by WorkLogiq. Use it independently or through Stavel.

## What is this?

`@worklogiq/mdcomposer` provides a TypeScript library and CLI for directory indexes, Home/Up navigation, metadata, local links and heading fragments, and whole documents, sections, named excerpts and page tables of contents. Explicit acquisition pins repository imports. Bundle verified public Markdown and assets for offline use, then transform links for a destination. Repository policy comes from consumer configuration; it does not assume a programming language, application stack, or MenuLogiq directory layout.

## How to run locally

Base contributions and pull requests on `main`. The original `develop` branch remains for history. In an existing clean clone, run `git fetch origin`, `git remote set-head origin -a` and `git switch main`. If you already have a local main, check its upstream and use `git pull --ff-only origin main`. Keep local work on its own branch and merge main there before opening a PR.

Use Node 24 LTS for development. The package declares Node >=20.19. CI selects Node majors 20, 22, 24 and 26 on Linux and Windows. Node 20 remains a compatibility target for existing consumers.

```sh
npm ci
npm run check
node dist/mdcomposer.cli.cjs --help
node dist/mdcomposer.cli.cjs lint --root /path/to/repository
node dist/mdcomposer.cli.cjs compose --root /path/to/repository --input docs --audience public --dry-run
```

## Install in a separate project

[Registry qualification and publication](https://github.com/worklogiq/mdcomposer/issues/2) are pending. After the local checks pass, run `npm pack` and use the exact archive it reports. In a disposable consumer project run the following, substituting its absolute path.

```sh
npm install --save-dev /path/to/worklogiq-mdcomposer-0.2.0.tgz
npm exec --offline -- mdcomposer --help
npm exec --offline -- mdcomposer lint --root . --input README.md
```

Select an existing Markdown file for the last command. If the executable is missing, check the local installation and the archive path. The standalone package works without Stavel. No postinstall hooks run. Generation plans and checks do not use the network, execute application code, or operate Git.

## Canonical documentation

Start with the [public documentation](docs/public/index.md) for a walkthrough and publication options.

- [Composition and configuration](docs/public/composition.guide.md)
- [Proposed 0.2.0 release notes](docs/public/changelog.overview.md)
- [Preparing a distributable document](docs/public/composition.guide.md#prepare-a-distributable-document)
- [Extraction provenance and verification boundaries](https://github.com/worklogiq/mdcomposer/blob/main/docs/internal/dev/mdcomposer-provenance.overview.md)
- [Agent skill](skills/mdcomposer/SKILL.md)
- [MIT license](LICENSE)

## Library

```js
import { lintDocuments, planCompose, applyChanges } from '@worklogiq/mdcomposer';

const result = lintDocuments({ root: '/path/to/repository', config: { roots: ['docs'] } });
const plan = planCompose({ root: '/path/to/repository', config: { roots: ['docs'] } });
if (!plan.diagnostics.some(item => item.severity === 'error')) applyChanges(plan);
```

CommonJS `require('@worklogiq/mdcomposer')` exposes the same API. Both builds bundle parser dependencies. TypeScript consumers should use NodeNext module resolution and install compatible Node types (`@types/node`). Type declarations describe the configuration, diagnostics, and serializable plan. `parseMetadata`, `validateMetadata`, `extractMarkdownLinks`, `rebaseMarkdownLinks`, `headings`, `headingSlugs`, `splitLink`, `decodePath`, and `externalLink` are also exported.

`applyChanges` preflights every destination and source hash before writing. A validation failure leaves all files unchanged. An operating-system failure during writes may leave a partially applied plan; this library does not promise transactional rollback. Stavel adds its own migration journal where needed.

## Standalone skill

```sh
npm run build
node dist/mdcomposer.cli.cjs export-skill --output /path/to/skills/mdcomposer --dry-run
node dist/mdcomposer.cli.cjs export-skill --output /path/to/skills/mdcomposer
```

The export contains the skill, references, bundled CLI, provenance manifest and licenses. It works after relocation without this checkout, npm installation, or network access. It still requires a compatible Node runtime. Place it in your agent's supported skill directory; exporting does not change agent settings.

## Contributing

Use a branch and preserve behavior with independently meaningful fixtures. Update command help and owning documentation with interface changes. Run `npm run check` and inspect `npm pack --dry-run`. Do not edit generated distributions as source. Report the scope of actual checks rather than claiming semantic or agent compliance from file/link validation.

## Source checkout

Use [the documentation map](docs/README.md) for the composition contract and maintenance decisions. Follow `src/README.md` to extend the parser or planner, `scripts/README.md` to diagnose builds and `tests/README.md` to qualify the shipped entry points. These contributor paths describe the source checkout. Installed consumers use the library or CLI above.
