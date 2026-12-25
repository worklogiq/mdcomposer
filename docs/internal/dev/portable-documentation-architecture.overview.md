# Portable documentation architecture

<!-- mdcomposer:meta
title: Portable documentation architecture
kind: overview
state: draft
audience: internal
owner: repository-maintainer
-->

This retrospective describes [f9e4816](https://github.com/worklogiq/mdcomposer/tree/f9e481619b7a1db7b580a39f4180e5efdf057441), the integrated result of issues #7 through #11. The [composition contract](../../public/composition.guide.md) owns user-facing behavior. The [delivery record](portable-documentation.execution-plan.md) explains the sequence and [provenance](mdcomposer-provenance.overview.md) records the extraction boundary. Recommendations below are proposed design decisions. They confer no release approval.

**Decision proposed for review.** Keep the shared composer and the separate publication boundary. Hold the initial public release until two cases of lost or hidden content are resolved. Concentrate changes on the interpretation of authored controls and validation of the final document. Both failures occur between already useful components. A new framework or plugin system would leave those failures intact.

## Responsibilities and dependency direction

The [CLI](../../../src/mdcomposer.cli.ts) handles options, configuration files, rendering diagnostics and exit codes. The [package entry](../../../src/index.ts) exposes the same services to TypeScript, ESM and CommonJS callers. Consumers supply roots, selection, publication policy, product identity and release decisions. No service depends on Stavel, a website, a Help server or a private repository.

| Boundary | Implemented responsibility | Effect |
| --- | --- | --- |
| [Acquisition](../../../src/sources.service.ts) and [GitHub adapter](../../../src/github.service.ts) | Resolve declared paths and revisions, verify or prepare cache entries and a lock | Only explicit acquisition may contact a provider, including preview |
| [Composition](../../../src/composer.service.ts) | Select files, expand imports, project navigation, validate references and calculate changes | Reads local files and produces a format-1 plan |
| [Markdown](../../../src/markdown.parser.ts), [passages](../../../src/excerpt.parser.ts) and [outlines](../../../src/page-outline.service.ts) | Parse content, locate source spans, select passages, derive heading identities and build outlines | Operate on text, without fetching imports |
| [Filesystem](../../../src/filesystem.util.ts) | Confine paths, reject links and junctions, hash inputs and preflight all changes | Applies a reviewed plan to its recorded root |
| [Bundle producer](../../../src/bundle.service.ts) | Call the same planner within a narrower public root, remove authoring controls and collect approved assets | Prepares a complete release tree in memory |
| [Bundle reader](../../../src/bundle-reader.service.ts) | Build or reconstruct inventory and check links, headings, context targets and digests | Reads a local directory without the producer checkout |
| [Destination service](../../../src/destination.service.ts) | Resolve against verified inventory, map routes and rewrite concrete destinations | Derives separate publisher input from the original bundle |
| [Distribution writer](../../../src/distribution.util.ts) | Check portable names, collisions, directory membership and existing bytes | Writes new files exclusively or reuses an identical tree |

The producer depends on the planner and reader. The destination service obtains the reader, link resolver and writer through the producer module's re-exports. It does not recompose sources. Both composition and distribution use real Markdown structure. Their writers differ deliberately. Authoring updates selected existing files after checking prior hashes. Distribution must never patch an older release in place. Neither writer guarantees rollback after an operating-system failure. Keep the last verified release and retry interrupted publication into a fresh directory.

## Processing and identity

### Acquisition and offline use

[Repository sources](../../public/sources.guide.md) are opt-in. A configured alias selects a provider, repository, ref, exact paths and optional local link mappings. A branch or tag is a request. The lock records the resolved commit and per-path SHA-256. Cached paths contain the alias, commit and producer path. A reviewed lock plus matching bytes supplies offline composition. A missing cache can be acquired at the pin. Moving a ref requires explicit refresh. Restoring the previous configuration and lock selects the previous edition if the bytes are retained.

The built-in adapter fixes the GitHub API origin, refuses redirects and requires exact tree entries with regular-file modes. Only an exact repository match receives the explicitly supplied token. CLI authentication needs both the private repository option and the dedicated environment variable. The provider is limited to 64 requests per acquisition, 15 seconds per request, 4 MiB per tree and 1 MiB per document. Configuration permits 32 Markdown paths in total. Host-supplied adapters are trusted code and own their transport and authentication. Imported text never becomes executable configuration.

The trust boundary includes configuration, lock and saved plans. A digest detects disagreement with a trusted pin. Replacing both lock and cache defeats that assumption. Acquisition plans contain source text, even though CLI acquisition preview displays paths and hashes. Treat caches, plans, logs and generated passages as potentially confidential. Public import requires reviewed source permission and public metadata. Linked files need their own approval. Raw HTML and remote URLs remain a reader concern.

### Composition and refresh

1. Resolve an explicit local root, discover inputs and load original bytes into a per-plan cache. File hashes bind loaded sources. Imported files can lie outside the input selection while remaining inside the root.
2. Parse Markdown with frontmatter masked at equal offsets. Distinguish authored directives from generated regions and code examples. Strip source navigation and existing generated payloads before selecting a whole body, source heading range or named comment range. Carry required reference definitions from the source.
3. Resolve nested imports at their producer path. A remote document remains within its declared source set or names another configured alias. A repeated file on the active stack is a cycle, including disjoint selections in that file. Sibling reuse is valid. Default import depth is 32. Each expansion checks a 10 MiB limit before later navigation, TOC and staging edits.
4. Rebase parsed destinations during expansion. The library's local `targetMap` acts on imported references, independently of the selected import. An optional staging directory relocates selected Markdown. Assets can remain outside the stage.
5. Compose destination regions, directory indexes, Home/Up navigation and enabled page TOCs. Validate the projected documents, links, reference definitions, headings and audience. Failed public projections clear changes. Other error plans can contain proposed text, but application refuses them.
6. Apply only after checking the recorded root, all source hashes, destination identities, prior hashes and file/directory conflicts. A plan is trusted write input. Rebuild it if policy or configuration changes. A dry run of `apply` displays the saved plan without rechecking its freshness.

| Identity | Meaning and compatibility boundary |
| --- | --- |
| Authored selector | A heading fragment selects a range in the cleaned source before nested expansion. A case-sensitive `#excerpt:name` selects a unique, non-nested, file-local region. Its boundaries remain authored. |
| Projected heading | One slugger per parsed document assigns ordered duplicate suffixes. Validation, page outlines and inventory reuse that algorithm on their respective text. Punctuation alone can yield an empty slug. |
| Managed region | Marker provenance hashes normalized source material. `inspectImportRegions` hashes the exact UTF-8 region including markers and gives UTF-16 slice offsets. Neither replaces a host's accepted edit record or a plan's source hash. |
| Portable document | Schema 1 uses the relative path as ID. Reordering navigation preserves it. A move or rename changes it. Context values resolve to paths and optional fragments. |
| Published route | A static rule or explicit map assigns a URL to a verified file. Optional anchor mappings change outgoing links. The publisher must actually create matching routes, attachments and target anchors. |

A shared slugger does not guarantee identical identities across different text. If B includes C's `## Topic` before B's own `## Topic`, embedding `b.md#topic` selects B's prose. After full composition, a link to that fragment lands on C's heading. B's own heading is now `topic-1`. Preserve existing selection semantics, explain the distinction and use a named excerpt for stable reuse. Do not silently reinterpret old embed directives as links into a rendered page.

### Distribution and schema evolution

The [bundle contract](../../public/bundles.guide.md) requires an explicit document list, positive public selection and declared assets. The default boundary is `docs/public`. Acquire sources relative to that boundary when building a bundle. The planner accepts existing local provenance in either boundary-relative or exact project-prefixed form. An unrelated prefix must fail. Local imported pages need selection, missing indexes may be generated, and the lock and cache stay outside the inventory.

The [schema](../../../src/bundle.types.ts) binds a product, version, revision and entry to ordered documents, parent navigation, ordered final headings, optional TOC spans, context mappings and hashed files. Navigation order follows selection, asset IDs and mapping keys are sorted, and the producer inserts no clock or machine path. Determinism assumes identical inputs, options, ordering and implementation. External links can still require connectivity.

The reader reconstructs the manifest and compares it deeply, then checks directory membership. An extra field in an otherwise identical manifest was refused. **Treat schema 1 as closed.** Even a parser change that alters slugs, titles or offsets can invalidate a historical bundle. Retain a frozen schema-1 fixture and its expected interpretation across releases. Changes to serialized meaning require an explicit reader strategy and a new schema version when incompatible. Keep release authentication, expected product/version/digest matching and bounded archive extraction with the host before it trusts the directory.

[Transformations](../../public/destinations.guide.md) consume a verified bundle and emit Markdown, assets and `routes.json`. The original portable manifest stays with the original bytes. Rewrites can move every later offset. A publisher should resolve its outline and heading inventory before rewriting or rederive positions from the output. Keep the portable bundle as the source for independent destinations and rollback.

### Extension and developer experience

- `planAcquisition` is asynchronous. A trusted host may supply a `SourceAdapter` implementing `resolve` and `read`. The current abstraction assumes owner/repository naming and a 40-character lowercase hexadecimal commit ID. It suits Git-like sources. The CLI never loads an adapter from repository code.
- `planCompose`, `lintDocuments`, `applyChanges` and `inspectImportRegions` support authoring and review. `targetMap` and byte inspection are host APIs. The CLI also owns standalone skill export. The public surface deliberately differs at those integration points.
- `bundleDocuments`, `readBundle` and `transformBundle` are synchronous Node APIs. `readBundle` returns verified file buffers. A browser needs a host adapter. A typed `DestinationConfig` lets a publisher construct a static policy or data-only mapping without a plugin loader.
- Lint and composition normally return diagnostics. Acquisition can reject its promise. Application, distribution and verification can throw. The CLI wraps failures for JSON and distinguishes refusal from argument errors. Consumers currently need both diagnostic inspection and exception handling. Preserve those return shapes while improving location and error detail.

## Consumer fit

The following distinctions reflect the integrated consumer designs and existing Help and philosophy tooling reviewed against this revision. Existing Help behavior and proposed shared reading behavior differ. No private package, application vocabulary or permission model is required by the producer.

| Consumer | Reusable mechanism | Remaining responsibility |
| --- | --- | --- |
| Stavel philosophy distribution | Local composition, canonical target mapping, exact region inspection and adjacent directive offsets | The host compares approved envelopes, preserves amendments and controls replacement. Keep the vendored input until independent registry qualification. A full public tree still needs its external dependencies reviewed. |
| Shared engineering documentation | Locked producer paths, explicit refresh, named excerpts, mapped images and offline replay | Review lock changes, retain matching bytes and grant public inclusion per source. A cache link is unsuitable for public delivery. |
| Editable WorkLogiq project README | Select the README and only the required import operations. Review planned changes before application. | The host must compare previously accepted regions before refreshing. A source hash taken today cannot detect earlier manual edits to an owned region. |
| Public marketing site | Use one verified edition, order the sidebar from navigation and route by document and section identity. Use a map when a clean URL differs from the static filename rule. | The integrated site design anticipates a shared reader. Its production implementation was not present at review. Enforce stricter URL and remote-image policy, release identity and safe rendering at admission. |
| Contextual Help | A verified article, context target, heading list and logical assets can feed a host adapter. | Existing Help schema 1 expects audience-qualified IDs, content paths and context-to-ID registration. A runtime response represents one article with selected assets and fallback information. Its host enforces authorization. Dispatch by contract family and version. Never cast the portable manifest to a Help response. |
| Offline application | The directory and [independent reader fixture](../../../tests/bundle-reader.fixture.cjs) need no producer checkout. | Use verified local assets and handle external URLs explicitly. Keep the last good edition during failed updates. Restrict extraction and storage by host policy. |
| Release notes and history | An approved Markdown article can ship with the same version, revision, headings and digests as its guides. | A release catalog owns channel, chronology, aliases, gaps, upgrade paths and prior editions. A bundle lacks the authority to declare a release published or identify the latest version. |

**Reader interoperability.** The current Help renderer derives local ASCII fragments for a subset of heading levels and uses document-wide focus. This can disagree with formatted, duplicated or Unicode headings and with two mounted readers. A shared reader should verify heading order against the inventory, scope focus to the active article and resolve links and images through host-supplied lookups. Validate compatibility when enabling richer Markdown dialects.

**Responsive assets.** One logical asset has a default path and digest plus an optional dictionary of named path/digest pairs. Ordinary images need no copies. A four-way desktop/mobile and light/dark set is representable. Schema 1 does not declare required combinations, media types, dimensions, ordered fallback, capture approval or access rights. Alt text belongs to the Markdown use site. Consumers must validate the required set and its release binding, select only authorized variants and avoid fallback on failed integrity or denial. A policy tied to the verified edition can supply those checks without altering schema 1.

## Findings and design decisions

The [regression suite](../../../tests/README.md) covers important success and refusal cases. The examples below are additional observations at the reviewed revision. They are proposed acceptance cases for future engineering. The [release story](mdcomposer-public-release-qualification.story.md) retains ownership of artifact qualification.

### Publication blockers

Both cases were reproduced with the integrated library. They concern valid authored material and successful operations. Passing package and regression checks alone cannot establish these guarantees.

**B1. A successful plan can break its own refresh boundary.** In `a.md`, put a standalone `<!-- @include(b.md) -->` between a title and a later heading with a broken link. In `b.md`, open a tilde code fence and let end-of-file terminate it. CommonMark accepts the source. In the joined document the fence consumes the generated end marker and the authored tail. Targeted include and default composition reported no error. The projected heading disappeared, link validation missed the broken link and `inspectImportRegions` rejected the proposed text. Bundle generation caught the unmatched marker separately.

Require a final structural check on every generated destination after expansion and relocation, independent of TOC, indexing and audience choices. Check ownership, marker pairing and preserved authored structure. Refuse unsafe joins before writing and identify the originating directive. Do not silently append syntax to authored passages. Verify both refusal and repeat refresh with properly closed fences, nested passages, literal marker examples and staged output.

**B2. Public projection can delete prose and still verify.** On an explicitly public page after the title, place `<!-- @public-note --> Keep this introduction.` on its own line followed by a blank line. The Markdown HTML node contains the comment and following prose. `publicText` matches the control prefix and removes the entire node. The page, its transformed copy and its digest were identical to the version with only a standalone public marker. The same loss occurred with prose after the exact marker. Integrity checks faithfully verified the already shortened page. The authoring file was unchanged.

Use one AST-based classifier for exact standalone controls with original byte or string spans. Share it across authorization, page header detection, import stripping and public projection. Preserve unrelated comments and same-line text. Refuse genuinely ambiguous owned controls. Test projection against independently expected prose, including lookalike names, code examples, metadata and excerpt boundaries, before relying on digests.

### Architectural corrections recommended before publication

| Observation | Proposed decision and acceptance evidence |
| --- | --- |
| Link validation and transformation disagree on target roles. A reference image pointing at a selected Markdown page verified with no assets and transformed to a page URL. An empty inline destination verified and then failed transformation. A public link to an existing cache directory without an index passed ordinary lint. | Preserve the use-site role for inline and reference images. Share typed target resolution, including explicit handling of empty URLs and cache paths before directory shortcuts. Require local bundle images to resolve to declared assets. Keep ordinary document and attachment links valid. Test lint, bundle, verification and preview together. |
| Heading inventory and visible TOC differ. A page can suppress its title, exclude a heading, omit levels or opt out entirely. | Correct reader guidance. Render or move the exact managed UTF-16 span once. For a custom outline, read its ordered link targets and join them to the full heading map. An absent span grants no instruction to add an outline. Test opt-out, duplicate headings, filtering and transformed links. |
| Selection and rendering can assign the same fragment to different prose. Nested diagnostic positions can be relative to a trimmed passage. | Document the two coordinate systems. Preserve file, original location and import chain through selection, or omit uncertain coordinates. Test an unavailable nested excerpt after leading prose and a duplicate introduced by an earlier import. |
| Schema validation depends on the current parser. A just-generated round trip cannot detect historical drift. | Preserve previously qualified bytes as a compatibility fixture with expected headings, TOC spans, navigation and links. Require a deliberate compatibility decision if a later reader rejects or reinterprets them. |
| The recursion stack limits depth and cycles. Expanded bytes limit output. Neither bounds total repeated expansion work. | Set a cumulative per-plan work budget with actionable refusal and no writes. Profile repeated sources before caching transformed fragments. Keep context-dependent rebasing, visibility and stack checks intact. |

**Scaling evidence.** A small local probe selected only the first file, with two includes of the next file at each level and an empty leaf. At depths 2, 4, 6 and 8, output stayed below 1 KiB while elapsed time grew from roughly 18 to 631 ms on one Windows Node 20.19.6 run. These are observations, not a throughput guarantee. At depth eight there are 256 leaf visits for nine distinct files. Original bytes are cached, while passage parsing and expansion repeat. The planner also scans directories against document sets, preflight compares changes pairwise, and destination matching scans token ranges per link. Transformation reads the whole bundle again to detect changed inputs. Retain that safety property when reducing memory or I/O.

### Subsequent enhancements

- Introduce optional author-owned document and section keys with collision checks, explicit rename aliases and edition-aware migration only when cross-version continuity is required. Preserve current paths and slugs as resolvable targets for historical editions.
- Consider a future reader contract with selected outline entries and generic asset descriptors once two independent consumers agree on the semantics. Keep screenshot generation, theme choice, authorization and UI state in consumers.
- If profiles justify it, share an immutable analysis per exact text revision and index destination spans. Separate source resolution, expansion and navigation orchestration inside the composition service. Reuse the same parsing rules for changed text. Avoid caching by filename alone.
- Consider a browser-safe inventory decoder and consistently typed failure details. A new provider transport, publisher SDK or generic plugin host needs a concrete use case.

### Acceptable documented limitations

File-level cycle checks reject even disjoint recursive selections. Manual outline detection is heuristic and supports explicit opt-out. Empty slugs are unsuitable for deep links. Path IDs survive reordering but change on moves. Raw HTML sanitization, responsive presentation, authenticated release discovery, archive extraction and live destination creation stay outside this tool. GitHub private access has mock coverage. No live private credentials or downstream deployment were required for this assessment.

## Implemented corrections for 0.2.0

The findings above describe the review baseline. The corrected pipeline retains the same dependency direction. The [control parser](../../../src/control.parser.ts) classifies standalone comments. Expansion probes each payload for a visible closing marker. The final relocated projection checks region pairing and active import ownership before apply. A [shared target resolver](../../../src/link-target.service.ts) classifies use sites against either a local projection or a closed inventory. A directory can be a local link destination. Portable references must identify an inventory member.

[Source traces](../../../src/source-trace.util.ts) reverse sparse edits to recover the authored position and callers. They end at publication. The transformer diagnoses its verified input. Per-plan source reuse and cumulative limits bound repeated import traversal. See the [measurement procedure](portable-documentation.execution-plan.md#expansion-cost).

The [frozen reader test](../../../tests/reader-compatibility.test.cjs) protects schema 1 independently of the producer. Keep its UTF-8 bytes, hashes, heading records and selected range fixed. The earlier reader and the candidate accept the same hand-authored fixture. Parser upgrades must pass that contract and preserve valid archived releases. The strict verifier still recomputes metadata. If behavior changes, provide compatible interpretation before shipping the change.

The MK1 reader reviewed at 4377cb67 expects ordered text, depth and slug records and scopes its anchors. The adapter must validate renderer agreement, apply the [selected span](../../public/bundles.guide.md#present-the-selected-outline-once) once and resolve document, fragment and asset paths within the approved release. Check nonempty slugs and renderer dialect differences before ingestion. Choose responsive variants in the consumer. Runtime Help authorization and context lookup stay separate. Stable IDs, aliases, richer descriptors, browser decoding, publisher integrations and schema migration infrastructure remain future work.

## Release decision at the review baseline

**Recommend 0.2.0 as the first public target after correction.** The [manifest](../../../package.json) still declares `0.1.1-platform.1`, an identity used by an earlier vendored candidate. The expanded API and stricter publication behavior warrant a distinct development minor. [Semantic Versioning](https://semver.org/spec/v2.0.0.html#spec-item-4) allows major-zero evolution. State compatibility explicitly for author directives, generated region inspection, plan format, CLI options, dual module exports and schema-1 readers. Package version, plan format and inventory schema evolve independently. There is no reason to increment the bundle schema solely for a package release.

The proposed next engineering scope is to restore the two content guarantees and settle the pre-publication corrections above. Preserve existing examples and host integration fixtures. Demonstrate that malformed inputs fail before writes, valid repeated output is identical and the same historical directory is readable across versions. Requalify the exact packed artifact in clean CLI and TypeScript consumers under the [release story](mdcomposer-public-release-qualification.story.md). Registry access, version availability, tagging and publication remain separate maintainer decisions. No production or consumer change is part of this design.
