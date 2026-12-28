# Composition and validation

<!-- mdcomposer:meta
title: "Composition and validation"
kind: design
state: draft
audience: internal
owner: composition
updated: 2026-12-25
-->

## Contract and context

[Authoring semantics](../../../../public/composition.guide.md) apply to both a repository edit and the projection requested by [distribution](../distribution/distribution.design.md). Inputs are authored files, policy and any [locked sources](../../features/acquisition/acquisition.design.md). Navigation, import payloads and proposed changes are derived. The host owns acceptance of previously generated content.

## Data flow and responsibilities

1. Resolve an explicit local root, discover inputs and load original bytes into a per-plan cache. File hashes bind loaded sources. Imported files can lie outside the input selection while remaining inside the root.
2. Parse Markdown with frontmatter masked at equal offsets. Distinguish authored directives from generated regions and code examples. Strip source navigation and existing generated payloads before selecting a whole body, source heading range or named comment range. Carry required reference definitions from the source.
3. Resolve nested imports at their producer path. A remote document remains within its declared source set or names another configured alias. A repeated file on the active stack is a cycle, including disjoint selections in that file. Sibling reuse is valid. Default import depth is 32. Each expansion checks a 10 MiB limit before later navigation, TOC and staging edits.
4. Rebase parsed destinations during expansion. The library's local `targetMap` acts on imported references, independently of the selected import. An optional staging directory relocates selected Markdown. Assets can remain outside the stage.
5. Compose destination regions, directory indexes, Home/Up navigation and enabled page TOCs. Validate the projected documents, links, reference definitions, headings and audience. Failed public projections clear changes. Other error plans can contain proposed text, but application refuses them.
6. Apply only after checking the recorded root, all source hashes, destination identities, prior hashes and file/directory conflicts. The CLI includes a new saved-plan file in this same preflight without serializing it into its own payload. The `plan` command then writes just the JSON. Other authoring commands apply the combined changes. A plan is trusted write input. Rebuild it if policy or configuration changes. A dry run of `apply` displays the saved plan without rechecking its freshness.

## Required mechanisms and alternatives

Lint reads existing text and returns diagnostics. Metadata initialization is a distinct edit operation that supplies missing metadata while retaining existing values. Public refresh checks that an existing import region has an adjacent matching directive and that recorded source paths match the selected source. Allow the project prefix at the public boundary for existing local provenance.

Use [exact standalone controls](../../../../../src/control.parser.ts) on parsed top-level nodes. A prefix match can consume prose sharing an HTML node. An implicit fence or raw block ending at source EOF can swallow the next document's marker. Probe each insertion, including nested payloads, for its parsed closing marker. Check final relocated region pairing and active directive ownership even without navigation, audience projection or TOCs. Reject unsafe joins. Never complete an author's syntax automatically.

An import marker records normalized source provenance. The library's `inspectImportRegions` returns marker-inclusive UTF-8 digests, UTF-16 spans and associated directive offsets. A host that protects local amendments must compare with its last accepted envelope. Planning today cannot detect an earlier manual edit by itself.

A shared slugger does not guarantee identical identities across different text. If B includes C's `## Topic` before B's own `## Topic`, embedding `b.md#topic` selects B's prose. After full composition, a link to that fragment lands on C's heading. B's own heading is now `topic-1`. Preserve existing selection semantics, explain the distinction and use a named excerpt for stable reuse. Do not silently reinterpret old embed directives as links into a rendered page.

A named selection requires unique, case-sensitive, non-overlapping boundaries in a file. Leave declarations in the source. Assign final duplicate suffixes in parsed order. Generate directory indexes separately from page outlines. Respect manual indexes, opening titles, outline opt-out, depth, minimum count and exclusions. Skip empty slugs in automatic outlines. Interpret a full heading inventory separately from the selected outline.

## Compatibility and operation

Resolve reference definitions with the link or image role of each use. Reject empty destinations, directory syntax on files, images targeting Markdown and public cache references. Ordinary local links can point to a directory. A directory fragment requires an index or README. Validate final target headings and audience. Reverse [sparse edits](../../../../../src/source-trace.util.ts) to report original lines and UTF-16 columns with outermost callers first. Diagnostics on an exported bundle start at that artifact.

Bound repeated work per plan by default to 4,096 import visits and 64 MiB cumulative input, including sibling repeats. Reuse cleaned text, provenance and audience within the plan. Caching expanded results by filename would lose selection, stack and relocation context. Depth and final byte limits alone miss exponential traversal of tiny leaves. Exceeding the budget returns no changes. See [measurements](../../../dev/portable-documentation.execution-plan.md#expansion-cost).

## Release review corrections awaiting integration

Metadata initialization must anchor to an authored heading or the file prefix. A heading inside a refreshed region could lose the metadata with its next replacement. Quote YAML and escape embedded HTML terminators when a title would close its own metadata comment. A target outside the input selection still needs valid metadata before a public page can reference or import it. A collection that stringifies to a public label is not a valid audience.

Serialize decoded filenames separately from query and fragment text. The resulting Markdown must parse back to the intended link, including its title and any reference definition. Preserve directive syntax separately because HTML comments do not decode Markdown entities. Reject misplaced CLI options before writes, especially staging options passed to saved-plan application. These corrections preserve the existing ownership model and formats.

## Verification and slices

Exercise [passages](../../../../../tests/passages.test.cjs), [outlines](../../../../../tests/outline.test.cjs), [boundary refusal and repeat refresh](../../../../../tests/boundaries.test.cjs), [trace locations](../../../../../tests/locations.test.cjs), [budgets](../../../../../tests/expansion-budget.test.cjs) and [preflight](../../../../../tests/composition.test.cjs). Compare authored bytes around generated spans, including BOM, mixed line endings and staged output. Check all destinations remain unchanged on preflight refusal.
