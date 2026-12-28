# Markdown composition and configuration

<!-- mdcomposer:meta
title: Markdown composition and configuration
state: draft
audience: public
owner: WorkLogiq
-->

## Commands and library

The CLI requires an explicit `--root PATH` for document work. Select relative files, directories or globs with repeated `--input`; supported glob operators are `*`, `**` and `?`. `--config FILE` loads declarative JSON. Use `--help` for every supported option.

- `compose`: include, embed, indexes/navigation and final validation.
- `acquire`: fetch explicitly configured repository paths and pin them for offline composition. This command can use the network even with `--dry-run`.
- `index`, `include`, `embed`: targeted generation followed by validation.
- `lint links|metadata|all`: read-only diagnostics.
- `metadata init`: add missing comment or YAML frontmatter metadata; existing metadata is retained.
- `plan`: emit a JSON composition plan. `--output-plan FILE` saves a new plan file, refusing differing existing content; `--dry-run` writes nothing.
- `apply --plan FILE`: preflight and apply a reviewed plan. Optional `--root` must match its recorded root.
- `bundle` and `verify-bundle` build and check a [portable distribution](bundles.guide.md).
- `transform` creates [destination copies](destinations.guide.md) from verified input.
- `export-skill --output DIR`: preflight and export a self-contained skill. Identical files are reused and differing files refuse before writes.

Use `--key value` or `--key=value`. Only `-n` (preview) and `-h` (help) have short forms. Do not combine short flags. Help takes precedence and never opens the project. All commands accept `--json`. Use each option once except for repeated document inputs.

| Command | Options in addition to `--root` and `--json` |
| --- | --- |
| `embed`, `include` | Optional `--input` (repeatable), `--config`, `--out`, `--audience all\|public\|internal`, `--output-plan` |
| `compose`, `index`, `plan`, `metadata init` | Same options plus `--format comment\|frontmatter` for missing metadata, including generated indexes |
| `lint` | Optional `--input` (repeatable) and `--config` |
| `apply` | Required `--plan`. Root is optional |
| `acquire` | Required `--config`. Optional `--refresh` and `--private OWNER/REPO` |
| `bundle` | Required `--config` and `--out` |
| `verify-bundle` | No additional options |
| `transform` | Required `--config`, `--out` and exactly one `--input` |
| `export-skill` | Required `--output`. Omit `--root` |

Use `--dry-run --json` to preview writes. The read-only commands `lint` and `verify-bundle` reject `--dry-run`. With `apply`, preview displays the saved plan without checking freshness.

`--out` stages Markdown. Keep `--output-plan` separate from authored files and planned destinations, including their parent paths. The CLI checks all destinations together before writing. It reuses an identical saved plan. With authoring commands other than `plan`, a newly written JSON file appears in `changed` alongside Markdown. The saved plan itself contains only the composition changes. Regenerate it to change inputs, audience or destinations. Use only trusted plans.

Metadata initialization derives a title from the first authored top-level heading. If it has no usable text, as with an image-only heading, or no such heading exists, the filename supplies the title. Generated headings cannot own metadata. Supply audience as a single string. Correct conflicting or invalid metadata on referenced public dependencies before publishing.

`lintDocuments({root,inputs?,config?})` returns `{ok,diagnostics}`. `planCompose({root,inputs?,config?,outputDir?,operations?,targetMap?})` returns a JSON-serializable format-1 plan with `root`, source hashes, planned changes, operations and diagnostics. Operations are `include`, `embed`, `index` and `metadata`; default composition runs the first three. A planned change contains a relative `path`, `beforeHash` or null for a new file, and UTF-8 `content`. `applyChanges(plan)` refuses any error diagnostic or stale source/destination before writing. These operations run offline and never execute repository code or Git. Only explicit source acquisition can use the network.

Diagnostic fields are `ruleId`, `severity`, `message`, and optional `path`, `line`, `column` and [`inclusionChain`](#diagnose-composition-failures). Library calls do not print or terminate the process. CLI exits are 0 success, 1 validation/refusal, 2 argument errors.

## Configuration

```json
{
  "roots": ["docs/internal", "docs/public"],
  "ignore": ["docs/internal/_archive/**", "**/templates/**"],
  "audience": "all",
  "defaultAudience": "internal",
  "requiredMetadata": ["title", "state", "audience"],
  "metadataFormat": "comment",
  "publicAudience": "public",
  "publication": {"requirePublicMarkerForCrossRoot": true},
  "maxDepth": 32,
  "maxImports": 4096,
  "maxImportBytes": 67108864,
  "maxExpansionBytes": 10485760
}
```

Roots and output directories are relative to the consumer root. Defaults are root `.`, no required metadata fields, audience `all`, missing audience `internal`, comment metadata, depth 32 and 10 MiB expanded Markdown per destination. `.git`, `node_modules`, `dist` and `coverage` are ignored. No global configuration or installation-relative project root is used.

The plan shares a budget of 4,096 import visits and 64 MiB of imported input across all selected documents. Each include or embed counts the full UTF-8 source before section selection, even on reuse. Top-level inputs do not count as imports. Both limits accept nonnegative safe integers. Zero disables nonempty work under that limit. The bundle command accepts the same two settings. If a plan exceeds a limit, reduce repeated expansion, select smaller input groups or review the budget before increasing it. Depth and per-expansion size checks still apply.

Consumers own lifecycle enums, filename kinds, acceptance, archive policy and application-specific layout. A required field check only establishes its presence. Missing values that cannot be inferred remain diagnostics; metadata initialization never marks documents accepted. Legacy `## Status` fields are readable when no canonical comment/frontmatter metadata exists.

Use a top-level metadata comment or opening YAML frontmatter. A legacy Status heading must be an authored, top-level heading with visible fields in paragraphs or hyphen lists. Fenced examples, block quotes, inline comments and generated regions cannot supply the page's publication metadata or its standalone `<!-- @public -->` marker.

## Include and embed

Select Markdown inside the explicit consumer root. For [cross-repository imports](sources.guide.md) configure `sources` with a repository, ref and allowed paths per alias. Run `acquire --root . --config sources.json` explicitly before using `<!-- @embed(repo:alias/path.md#heading) -->`. The composer reads hash-verified local sources. Only explicit acquisition can contact GitHub.

Directives occupy a standalone HTML-comment line outside code fences:

```md
<!-- @include(./shared-document.md) -->
<!-- @embed(./shared-document.md) -->
<!-- @embed(./shared-document.md#section-slug) -->
```

Include copies the complete document body. Embed without a fragment also copies the body for MenuLogiq syntax compatibility. With a fragment, embed copies the selected heading and subsequent content until the next heading of equal or higher rank. Heading IDs use GitHub-style duplicate suffixes. Heading levels remain unchanged.

Imported frontmatter, mdcomposer metadata and generated navigation/index blocks are removed. Ordinary prose, headings and code remain. Imports expand recursively; cycles, missing targets, missing sections, invalid markers, external imports, non-Markdown files and paths outside the root fail before applying changes. Expansion depth/size bounds are configurable. Imports do not execute templates or scripts.

Relative links, reference definitions and images are rebased from the original source to the destination. Concrete Markdown destination tokens identify what to replace, so titles and code-formatted labels remain unchanged even when they contain resource-like punctuation. The rebasing helper also updates real standalone include/embed directive targets when authoring documents move or their targets are renamed, retaining heading fragments. Fenced examples, inline/commented examples and managed provenance attributes remain unchanged. Source-local fragments retain their original referent by becoming source-document links. A section excerpt also carries reference definitions needed from its source; conflicting duplicate reference labels are diagnostics rather than silently changing their referent.

Author directives remain in in-place output, followed by managed start/end markers containing the canonical source path and SHA-256 provenance. Only the generated marker span is refreshed on later runs; every authored byte outside that span remains unchanged, including CRLF/LF mixtures, whitespace and a UTF-8 BOM. New generated regions use the surrounding line ending; imported payloads are normalized within those regions. Index/navigation refresh also replaces only its marker span, and first metadata/navigation insertion retains existing content without trimming. Operations that are not selected retain their existing generated regions. Malformed marker pairs fail. Dry-run plans consider all projected generated files, including new indexes. Complete generation is byte-idempotent.

The library-only `targetMap` option maps root-relative Markdown source identities to canonical root-relative Markdown targets, for example `{"sources/testing.md":"docs/philosophies/testing.philosophy.md"}`. Composition applies the map once to the imported payload's parsed link/image/reference destinations after nested expansion. Authored destination links, import selection and provenance continue to identify their original files. Unselected nested import directives relocate to retain their original source without following the canonical link map. Queries and fragments on imported links are retained, and final projected targets/headings/audiences are validated. Mapping identities themselves must not contain queries, fragments, absolute/external paths, traversal, duplicate normalized/case-folded source identities or symlinks/junctions. Sources must exist; targets must exist or be generated by the same plan. Existing mapped sources and targets are hash-bound even when outside selected inputs, so target edits invalidate a saved plan. With `outputDir`, mapped links subsequently follow staged target documents where selected; ordinary links to unselected assets retain their existing relocation behavior. The CLI does not expose this host-integration option.

`outputDir` stages generated Markdown under another contained directory and leaves authoring files untouched. References among staged Markdown files point to their staged counterparts. References to assets outside that selected set remain valid relative references to the originals; a publisher is responsible for packaging those assets too.

## Named excerpts

To share a passage independently of its heading, put this in `install.md` in an empty directory.

```md
# Installation

<!-- @excerpt(prerequisites) -->
Install Node.js and Git.
<!-- @endexcerpt -->

Continue with setup.
```

Put this in `README.md` next to it.

```md
# Quick start

<!-- @embed(./install.md#excerpt:prerequisites) -->
```

Run `mdcomposer embed --root . --input README.md --dry-run --json`, then omit `--dry-run --json` to apply. The generated region contains only “Install Node.js and Git.” Run it again to check that no file changes. The library equivalent is `planCompose({root: '.', inputs: ['README.md'], operations: ['embed']})` followed by `applyChanges(plan)`. Use `compose` to expand both nested includes and embeds.

Use standalone top-level comments with up to three spaces of indentation. Names start with an ASCII letter and may continue with ASCII letters, digits, dots, underscores or hyphens. Names are case sensitive and unique per file. Missing, malformed, unmatched, nested and overlapping declarations fail composition. A missing name fails at the import. Code examples and inline prose do not declare excerpts. A heading named Prerequisites remains available through `#prerequisites`.

Boundary comments remain in the authored source and are omitted from imports. Outer blank lines are removed. Body indentation is retained. Heading and named selections carry referenced definitions even when declared outside the selection. The same file-level cycle checks, audience checks, link relocation and source hashing apply. Declaring an excerpt grants no publishing rights.

## Diagnose composition failures

Use `--json` to inspect diagnostics. When available, `path`, `line` and `column` locate the original input (one-based lines and UTF-16 columns). An optional `inclusionChain` lists callers from the outermost document inward. Bundle planning errors expose `diagnostics` on the thrown error. Destination link errors can expose `location` in the verified bundle Markdown. Schema 1 omits private authoring paths and source maps.

Close code fences and raw HTML blocks within imported passages. A block that consumes the generated closing marker can conceal the following prose. Preview checks the projected boundaries even with navigation and outlines disabled. Correct the source before refreshing. Put each control in a standalone top-level comment. For example, `<!-- @public-note --> Keep this introduction.` remains ordinary content.

Give links and images nonempty destinations. Reference definitions retain the role of each use. An ordinary local link may point to an existing directory. A heading fragment needs a Markdown target such as its index or README. A portable link must resolve unambiguously inside the inventory. Use explicit filenames to avoid ambiguous shortcuts. A local image in a release needs a declared non-Markdown asset or variant. The reader owns media type checks. Keep public links out of the acquisition cache.

## Select passages and link to headings

A heading selector in an embed addresses the source with old generated payloads removed, before recursive expansion. A named excerpt addresses explicit boundaries. Use named excerpts for passages that must survive changes to matching titles. Ordinary fragment links address the final document after imports. If an include inserts another Topic before an authored Topic, the source selector `#topic` still selects the authored passage while the final authored heading becomes `#topic-1`. Review existing links when moving duplicates.

The composer uses a fresh GitHub slugger per document in Markdown heading order. Formatting and links contribute their child text. Inline code contributes its value. Images contribute no alt text to the label. Unicode letters can survive, punctuation can disappear and duplicate labels receive suffixes. Punctuation alone can yield an empty slug, which automatic outlines skip. Prefer meaningful text headings. A bundle records the ordered identities of its final published Markdown. Consumers should use those values and check renderer compatibility, particularly for raw HTML and Markdown dialect extensions.

## Automatic page tables of contents

Save a project setting such as this in `docs.json`, then run `mdcomposer compose --root . --input docs --config docs.json --dry-run --json`. Omit the last two flags to write. The library accepts the same object as `config` in `planCompose`. Use `index` to rebuild navigation from the text currently on disk, or `compose` to refresh imports first.

```json
{"roots":["docs"],"toc":{"minDepth":2,"maxDepth":4,"minHeadings":2,"exclude":["appendix"]}}
```

Setting `toc` to `true` selects levels 2 through 6, at least one heading and no exclusions. Depth bounds are inclusive from 1 to 6. Use final heading IDs for exclusions. In page metadata, `toc: false` opts out and an object overrides project settings for that page. Generation requires an enabled project. Explicit project `false` removes owned outlines during indexing. Omitting the setting leaves existing outlines alone except in public projections, which always refresh or remove generated outlines during indexing.

An opening H1 is the page title. The outline follows opening metadata, title and Home/Up navigation, before the introduction. Untitled pages use the same position without a title. For two level-two headings named Setup with a level-three Requirements heading between them, the result is

```md
<!-- mdcomposer:toc:start -->
- [Setup](#setup)
  - [Requirements](#requirements)
- [Setup](#setup-1)
<!-- mdcomposer:toc:end -->
```

Use a single empty pair of those standalone markers to choose a different insertion point. Each refresh replaces only the managed block. Missing ends, duplicate and overlapping spans fail. A page below the threshold loses its managed block. Directory `index.md` files retain their own navigation and never receive an outline. An authored Contents, Table of contents, TOC or On this page section, or an opening list of local fragment links, suppresses automatic generation. Set `toc: false` for other manual layouts.

The outline uses the final heading IDs shared by section selection and link validation, including duplicate suffixes and imported headings. Labels use escaped plain text. Code examples, YAML fields and the outline itself do not create headings. Imports strip generated outlines. A reader supplying its own navigation can omit the managed span, including its two comments.

## Read-only managed import inspection

`inspectImportRegions(contents)` accepts Markdown text and returns `{regions,diagnostics}` without loading files, composing content, accessing a repository or using the network. Each region is `{kind,start,end,sha256,directive?}`, where `kind` is `include` or `embed`, and `start`/`end` are original JavaScript UTF-16 string offsets suitable for `contents.slice(start,end)`. Offsets account for a leading BOM and preserve CRLF/LF differences. The lowercase SHA-256 identity hashes the exact UTF-8 bytes of that slice, including start/end markers, payload, attributes and internal line endings. Authored text outside the span does not change its identity; payload or marker edits do.

The optional `directive` is `{start,end,target}` for the nearest preceding standalone include/embed directive of the same kind when only whitespace separates its end from the region start. Its offsets use the original text, and `target` is the trimmed argument read by composition's same directive matcher; inspection does not resolve or load it. Code/prose examples, wrong-kind directives and intervening non-whitespace do not associate. An orphan region remains inspectable without a `directive`; the migration host must reject absent or unexpected ownership. A host may additionally identify the complete managed envelope with `contents.slice(region.directive.start,region.end)` and compare the pointer against its locked source. The region's own hash continues to cover markers/payload only.

Regions are returned in document order. A host can compare accepted ordered identities and region counts to detect changed, missing or additional generated spans; changing authored content may move offsets without changing an identity. This is byte inspection, not semantic policy reconciliation or authorization to overwrite edits.

Inspection and composition share the same Markdown AST marker reader. Machine markers occupy standalone HTML-comment lines. Fenced/inline code, indented code and marker examples embedded in prose are authored content and are ignored. Nested, mismatched, missing or malformed recognized standalone markers produce error diagnostics; inspection returns no partial region list after such an error. A closing marker hidden in code/prose does not close a genuine machine region. Composition also refuses malformed recognized standalone markers rather than silently ignoring them, and preserves inline prose examples when importing a document. `nav` and `index` spans are outside this inspection helper's scope.

## Audience and validation

Public documents cannot link to or import internal Markdown. When cross-root public-marker policy is enabled, public imports from a different configured root require explicit public metadata and a real `<!-- @public -->` HTML marker outside code. Final composed content is checked too. Generated prose does not confer publication authorization.

Link validation parses Markdown rather than scanning fenced examples. It checks inline/reference links, images, local files, heading fragments, encoded filenames and duplicate heading IDs. Existing directory links are valid without requiring an index; when a directory has an actual or planned `index.md` or an actual `README.md`, that document supplies its heading/audience checks. A directory fragment with neither document is diagnosed. Empty YAML frontmatter is a valid empty mapping. Legacy visible Status scalar values retain their Markdown text meaning, including inline-backtick values; canonical YAML metadata remains strictly parsed. Remote links are intentionally not fetched. Raw HTML links and renderer-specific custom anchors are outside this version's Markdown-link contract.

## Prepare a distributable document

A package README may combine installation instructions and a shared reference. Keep each passage in one source. Configure the actual authoring roots, include only approved sections and inspect managed regions after composition. Recheck relative links from the destination directory whenever a source moves.

1. Run `mdcomposer lint --root . --input docs` and inspect metadata and fragment errors. Substitute your configured paths.
2. Preview `mdcomposer compose --root . --input docs --audience public --dry-run`. Use `mdcomposer plan --root . --input docs --audience public --output-plan plan.json` to save a plan outside the inputs. Review paths, generated indexes and substitutions before `mdcomposer apply --plan plan.json`. If a source hash changes, prepare a fresh plan.
3. Lint the result from its intended root. Check an installed copy independently. Relative links to another package may work in a checkout and fail in an archive. Supply portable usage and failure guidance in the package itself.
4. Test a public destination with an internal nested import and a private link. Confirm refusal and unchanged destination bytes. Check the final file list and rendered text. The host must independently authorize images, attachments, raw HTML, search records and auxiliary files. A successful Markdown check cannot grant permission to publish them.

## Safety and recovery

Source and destination containment and symlink/junction checks happen before application. All source and destination hashes are preflighted before the first file write. Existing manual indexes are preserved; generated index blocks retain surrounding authored prose.

Expected validation/refusal failures write nothing. An OS error during writes can leave a partially applied plan. mdcomposer does not promise transactional rollback; use a backed-up workspace or a migration host with journaling for large reorganizations.

## Standalone skill distribution

Export from the source checkout or installed npm package. The export carries the skill, this guide, bundled CLI, licenses and asset hashes. Run its helper with `node scripts/mdcomposer.cli.cjs`; no source checkout or npm download is needed after relocation. The exported skill cannot export itself again because canonical packaging metadata belongs to the source package.

## Audience-specific staging

Use explicit inputs and `--audience public` for a public navigation projection. Keep other audiences available to the validator so references into restricted documents still fail. Do not inject navigation into an excluded page. When staging to an output directory, project only matching Markdown and fail on an incompatible manually maintained index. Previously staged files are outside the current plan. Use a fresh staging directory and publish only its reviewed output. The compose command does not package images, filter arbitrary prose or inspect downstream search indexes.

An explicit audience limits both in-place changes and staged files. For an explicit public projection, every managed import on a destination must follow a matching standalone directive separated only by whitespace. Its recorded source, when present, must agree with that directive. The plan must refresh every managed region, including navigation on pages and index blocks in index.md. Use full composition when a targeted command would retain stale output. Restore a missing directive from trusted history or review and remove the obsolete block before retrying. An error in this mode leaves no changes in the plan. Keep plans private because source hashes, paths and diagnostics can still identify other inputs. All-audience authoring retains the ordinary partial refresh behavior.
