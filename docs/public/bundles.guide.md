# Build a portable documentation bundle

<!-- mdcomposer:meta
title: Build a portable documentation bundle
audience: public
owner: WorkLogiq
state: draft
-->

Ship the same directory to an offline reader and a site build. The publishing step runs offline and leaves authored files untouched. Use a new output directory for each reviewed release.

## Try a small release

In an empty project with the CLI available, save this file as `docs/public/start.md`.

```md
# Start

<!-- mdcomposer:meta
audience: public
-->

## Install

Read [the installation steps](#install) again.
```

Save `release.json` at the project root. Supply the real product, version and source revision for an actual build. These values are supplied by the release owner and never inferred from Git.

```json
{
  "product": "atlas",
  "version": "1.0.0",
  "revision": "example-source-1",
  "documents": ["start.md"],
  "toc": true,
  "contexts": {"setup": "start.md#install"}
}
```

```sh
mdcomposer bundle --root . --config release.json --out releases/1.0.0 --dry-run --json
mdcomposer bundle --root . --config release.json --out releases/1.0.0
mdcomposer verify-bundle --root releases/1.0.0 --json
```

Open `releases/1.0.0/index.md` in a Markdown reader. This example generates the missing index. An authored index must appear in the document list. The default entry is `index.md`. Set `entry` to another included page to start there.

## Select public inputs

- The publication boundary defaults to `docs/public`. Set `source` to another dedicated public directory relative to the explicit project root. Use a project-relative configuration file and a disjoint output directory.
- List every approved source page by exact path relative to that boundary. Each needs public audience metadata. List local imported pages as well, since readers can open those pages independently. Links outside the boundary, unselected local pages, missing fragments and undeclared local files fail the build.
- Enable `toc` for automatic page outlines or supply heading limits such as `{"minDepth": 2, "maxDepth": 4}`. Outlines reflect the final expanded headings, including named excerpts.
- For a [pinned repository import](sources.guide.md), declare reviewed `sources` in the release configuration and set `publish: true` on every approved alias. Acquire with the public source directory as the root, for example `mdcomposer acquire --root docs/public --config ../../release.json`. Composition then uses the local lock and cache. Map links and images to selected local files and include those files in the release list. The bundle omits cache files and repository directives.
- Use relative Markdown links with explicit filenames, including `index.md` for directory links. HTTP, HTTPS, protocol-relative, mail and telephone links remain external. Remote resources still need connectivity. Prefer local images for offline readers.
- The planner refreshes imports, directory indexes and Home/Up navigation in memory. Canonical metadata, excerpt boundaries, import directives and their generated provenance wrappers are omitted from reader content. Review all remaining prose and comments for publication, including visible status sections. Audience labels and file hashes alone cannot authorize publication.
- Use simple portable names. Avoid hidden files, absolute paths, parent traversal, platform-reserved names, ambiguous case, symlinks and junctions.
- Use Markdown for links and images. Raw HTML, scripts and non-Markdown link syntaxes are outside the link contract. Readers must treat content as untrusted data, disable executable markup and constrain asset and link handling.

## Include images and attachments

Add an `assets` array to the configuration. Every listed file is public, including unreferenced variants. Keep protected material outside this set. A missing declared file fails before writing.

```json
[
  {"id": "logo", "path": "images/logo.png"},
  {
    "id": "dashboard",
    "path": "images/dashboard.png",
    "variants": {
      "desktop-light": "images/wide-light.png",
      "desktop-dark": "images/wide-dark.png",
      "mobile-light": "images/narrow-light.png",
      "mobile-dark": "images/narrow-dark.png"
    }
  }
]
```

Author ordinary images such as `![Dashboard](images/dashboard.png)`. Resolve the path relative to the article and find the corresponding asset in the manifest. A reader can choose a named variant or keep the original image as a fallback. Variant keys are consumer-defined. Use a distinct path for each file. The reader owns viewport, theme, accessibility and display policy.

## Consume schema 1

```ts
import { bundleDocuments, readBundle } from '@worklogiq/mdcomposer';

const config = {
  product: 'atlas', version: '1.0.0', revision: 'example-source-1',
  documents: ['start.md'], toc: true, contexts: {setup: 'start.md#install'}
};
const outputDir = 'releases/1.0.0';
const { changed } = bundleDocuments({ root: '.', config, outputDir });
const { manifest, files } = readBundle(outputDir);
const markdown = files.get(manifest.entry)!.toString('utf8');
```

Use `dryRun: true` for the same validated file list without writes. Both library functions throw on refusal. CLI JSON previews report proposed paths in `changes` and applied writes in `changed`.

The directory contains `manifest.json`, UTF-8 Markdown and declared asset bytes. Consumers should reject unknown schema versions. Schema 1 supplies these fields.

| Field | Meaning |
| --- | --- |
| `schemaVersion` | Integer 1 |
| `product`, `version`, `revision` | Release identity |
| `entry` | Start document ID |
| `documents` | Ordered records with path-based ID, path, title, SHA-256 and ordered final headings with text, depth and slug |
| `navigation` | Document IDs and parent IDs for the directory tree. Root parent is null. Declared sibling order precedes generated indexes. |
| `assets` | Logical ID, default path and SHA-256 plus a variant dictionary of path and SHA-256 records |
| `contexts` | Optional consumer keys mapped to validated bundle-relative pages and fragments |

The npm version identifies the tool. Composition plans use `format: 1` for local edits. Portable releases use `schemaVersion: 1` independently of both. The manifest version identifies your content. Keep verified releases unchanged. The strict reader checks the inventory, file hashes, links, heading metadata, navigation and spans against the actual documents. A future schema, unexpected fields, malformed records, missing files, inconsistent IDs or different bytes require investigation. Preserve the original artifact and a compatible reader when upgrading.

IDs survive navigation reordering. Renaming a file changes its ID. Use the ordered final heading records for anchors. Check that the renderer produces the same heading count, depths and text before attaching slugs. Scope DOM IDs and fragment links together when multiple articles share a view. Readers requiring nonempty or more restrictive IDs should reject incompatible pages during ingestion. Keep application routing, asset selection and access rules in the host.

### Present the selected outline once

Render the complete Markdown once, or move the generated outline into a separate view. When `document.toc` exists, take `markdown.slice(toc.start, toc.end)` as the selected outline, including its marker comments. Render `markdown.slice(0, toc.start) + markdown.slice(toc.end)` as the body. For a custom list, parse only the selected links and nesting in the slice. The full heading inventory includes titles, exclusions and out-of-range headings. An absent span supplies no automatic outline.

Offsets count UTF-16 code units from zero, start inclusive and end exclusive. Decode the verified UTF-8 bytes without normalizing newlines or Unicode. Slice before any edits. Destination transforms rewrite links in place, including outline links. Render that transformed Markdown directly or locate its markers again with a Markdown parser. Original offsets may no longer apply.

## Release and recover

Verify the directory, archive it once under the product, version and revision, and record its archive digest in a trusted release channel. Supply that same verified archive to the website and offline installer. Keep generated directories out of source control. Retrieve an earlier version from that channel, check its digest, extract into a fresh directory and verify again before switching readers. Inventory verification checks bytes and consistency. It cannot authenticate the publisher.

Preview and generation refuse conflicting or unexpected existing output. Identical output can be reused. Resolve broken references or approvals at their source and rebuild. An interrupted filesystem write can leave partial output. Preserve it for diagnosis and retry in a fresh directory. Continue serving the last verified version until verification passes.
