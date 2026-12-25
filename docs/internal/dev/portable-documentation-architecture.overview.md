# Portable documentation architecture retrospective

<!-- mdcomposer:meta
title: Portable documentation architecture retrospective
kind: overview
state: draft
audience: internal
owner: mdcomposer
-->

This evidence records the review of [f9e4816](https://github.com/worklogiq/mdcomposer/tree/f9e481619b7a1db7b580a39f4180e5efdf057441). The maintainer accepted retaining the shared composer and separate distribution boundary. The [current design](../product/mdcomposer.design.md) owns the implemented decisions. Read the observations below in their original time frame.

## Disposition at 0.2.0

The [hardening delivery](portable-documentation.execution-plan.md#accepted-hardening-scope) corrected both publication blockers and addressed shared target resolution (A), heading identity (B), selected outlines (C), diagnostic coordinates (D), frozen schema compatibility (E) and cumulative work (F). [Boundary tests](../../../tests/boundaries.test.cjs) distinguish preservation from successful hashing. The [release TASK](tasks/task-qualify-mdcomposer-for-a-public-npm-release-2096e9ac6bfa.recon.md) owns qualification and pending publication.

The original recommendation selected a distinct development minor because the prior version identified a vendored candidate and stricter validation affects consumers. See [major-zero versioning](https://semver.org/spec/v2.0.0.html#spec-item-4). No schema advance was required.

The reader from f9e4816 and the candidate both accepted the same hand-authored [schema-1 fixture](../../../tests/fixtures/schema-1/manifest.json). The candidate also read the previously qualified directory. These checks cover those exact inputs.

The subsequent MK1 review at 4377cb67 found an ordered heading contract with scoped anchors. The adapter must check renderer agreement, apply the [selected span](../../public/bundles.guide.md#present-the-selected-outline-once) once and resolve routes and assets within the edition. Independent Markdown rendering was exercised. The application itself was outside that qualification.

## Consumer fit at the baseline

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

## Findings at the reviewed revision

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
