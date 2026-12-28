# mdcomposer documentation

<!-- mdcomposer:meta
title: mdcomposer documentation
audience: public
owner: WorkLogiq
-->

Use one Markdown source for a repository, offline guides and published pages. Start with ordinary files and a local preview. Only explicit repository acquisition can use the network.

## Reuse a section

Save this as `install.md` in an empty directory.

```md
# Install

## Requirements

Install Node.js 20.19 or later.

## Next steps

Configure your project.
```

Save this as `quickstart.md` beside it.

```md
# Quick start

<!-- @embed(./install.md#requirements) -->
```

The guides use `mdcomposer` for an executable on your PATH. For a local npm installation replace `mdcomposer` with `npm exec --offline -- mdcomposer`. Run these commands in the directory containing both files.

```sh
mdcomposer embed --root . --input quickstart.md --dry-run --json
mdcomposer embed --root . --input quickstart.md
mdcomposer lint --root . --input quickstart.md
```

The generated region below the directive contains the following Markdown.

```md
## Requirements

Install Node.js 20.19 or later.
```

Change the sentence in `install.md` and rerun the embed command. The quick start keeps its title and directive. To let the heading change too, use a [named excerpt](composition.guide.md#named-excerpts).

## Choose a workflow

- [Compose, preview and validate Markdown](composition.guide.md) with the CLI or TypeScript API.
- [Generate a page outline](composition.guide.md#automatic-page-tables-of-contents) from the final article headings.
- [Pin shared passages](sources.guide.md) and work offline.
- [Build a portable release](bundles.guide.md) from approved documents and assets.
- [Transform links](destinations.guide.md) for static paths or publisher-assigned IDs.
- [Review candidate changes and compatibility](changelog.overview.md).
