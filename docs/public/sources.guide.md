# Compose from another repository

<!-- mdcomposer:meta
title: Compose from another repository
state: draft
audience: public
owner: WorkLogiq
-->

Choose the files a project may use. Acquire them once, review the lock and compose offline. Only `acquire` can contact GitHub. Public sources require no checkout, Git executable or account.

## Try a pinned section

In a new project, save this as `sources.json`. The example selects an immutable revision of mdcomposer's own guide.

```json
{
  "sources": {
    "manual": {
      "repository": "worklogiq/mdcomposer",
      "ref": "7c654bfbee1fb7c7865216f07d717d9225b6da63",
      "paths": ["skills/mdcomposer/references/composition.guide.md"]
    }
  }
}
```

Create `page.md` in the same directory.

```md
# Project defaults

<!-- @embed(repo:manual/skills/mdcomposer/references/composition.guide.md#configuration) -->
```

Run the installed executable.

```sh
mdcomposer acquire --root . --config sources.json --dry-run --json
mdcomposer acquire --root . --config sources.json
mdcomposer embed --root . --config sources.json --input page.md --dry-run
mdcomposer embed --root . --config sources.json --input page.md
```

The page now includes the Configuration heading and its section. Repeat the last command to check for zero changes. Acquisition preview can read GitHub and reports paths and hashes without writing. Composition preview is entirely local.

## Review, update and replay

Use a lowercase full commit SHA, `branch:main` or `tag:v1.2.3`. Aliases start with a lowercase ASCII letter and use lowercase letters, digits and hyphens. List exact repository-relative paths with forward slashes, including nested imports. The GitHub adapter [resolves explicit refs](https://docs.github.com/en/rest/commits/commits#get-a-commit) and walks the containing Git trees to refuse symlinks and submodules. It reads regular file blobs without following redirects.

Review `.mdcomposer/sources.lock.json` alongside your configuration. Each pin records provider, repository, requested revision, resolved commit and SHA-256 hashes by path. Keep this lock under version control when appropriate. Treat it as trusted input. A checksum cannot authenticate a replacement of both the lock and the bytes.

Keep `.mdcomposer/sources/` out of version control, especially for private content. For offline use transfer it byte-for-byte with the lock and config to the same relative paths. With only the lock, `acquire` retrieves missing files at the pinned commit and checks their hashes. To change the reviewed set or follow a new branch or tag position, run `acquire --refresh` with the same root and config, first with `--dry-run --json`. Review the new lock and composed changes. Restore the earlier configuration and lock to revert. Old cache trees remain available. If integrity fails, restore reviewed bytes or move aside the affected cache file and reacquire against the trusted lock.

Use `--private owner/name` on acquisition to authorize one exact configured repository with a read-only token supplied through `MDCOMPOSER_GITHUB_TOKEN`. The CLI ignores this variable without that option. Keep credentials outside documents, configuration, locks and plans. Treat caches, imported text, composition plans, logs and output as potentially confidential. Review untrusted Markdown before rendering or distributing it.

## Imports and publication

For another source named `handbook`, a page can use these standalone comments.

```md
<!-- @include(repo:handbook/docs/intro.md) -->
<!-- @embed(repo:handbook/docs/intro.md#setup) -->
<!-- @embed(repo:handbook/docs/intro.md#excerpt:requirements) -->
```

Nested relative imports resolve against their producer document. Another configured alias can be selected explicitly. Cycles, unlisted paths and missing sections fail. Use `compose` when a nested import needs both operations. Normal depth and expansion limits apply. The default adapter permits up to 32 UTF-8 Markdown files, 1 MiB each, with at most 64 GitHub requests per acquisition, a 15-second timeout per request and 4 MiB per tree response.

HTTP, HTTPS and mail links remain external. Relative links and definitions can target another pinned Markdown file. They rebase to that local cache, including source-local heading references. Public documents cannot link to the cache. For images, attachments or links to published pages, provide a `links` mapping on the source, such as `{"docs/pic.png":"assets/photo.png","docs/intro.md":"guide.md"}`. Keys identify repository paths in the producer. Values identify existing reviewed files relative to the consumer root. Fragments and queries survive relocation. The adapter never downloads linked images or arbitrary attachments. Unlisted local references fail.

To import into public documents, explicitly set `"publish": true` on each participating source and declare public audience metadata in each imported document. A configured cross-root marker policy also requires an authored `<!-- @public -->` when crossing repository boundaries. Only authorize reviewed material. Exclude caches from publishing and serve solely the verified bundle.

## Programmatic acquisition

```js
import { readFileSync } from 'node:fs';
import { planAcquisition, planCompose, applyChanges } from '@worklogiq/mdcomposer';

const root = process.cwd();
const config = JSON.parse(readFileSync('sources.json', 'utf8'));
const acquisition = await planAcquisition({ root, sources: config.sources });
applyChanges(acquisition);
const plan = planCompose({ root, config, inputs: ['page.md'], operations: ['embed'] });
applyChanges(plan);
```

Acquisition rejects configuration or retrieval failures before writes. Its plan contains complete source text. Applying either plan checks source and destination hashes before writing. Operating-system failures can interrupt writes. The cache files are planned before the lock so a subsequent acquisition can reuse verified files.

For a trusted provider, set the source's `provider` to `mirror` and supply `adapters: { mirror: adapter }` to `planAcquisition`. The TypeScript `SourceAdapter` resolves `resolve(repository, ref)` to a full immutable commit ID and returns UTF-8 bytes from `read(repository, commit, file)`. Both functions are asynchronous. The host owns provider credentials and transport restrictions. The CLI loads no provider code from configuration. Offline composition uses the same lock for any provider.
