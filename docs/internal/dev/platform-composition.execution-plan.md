# Platform composition contract delivery

<!-- mdcomposer:meta
title: Platform composition contract delivery
kind: execution-plan
state: complete
audience: internal
owner: WorkLogiq
-->

This record preserves the completed delivery sequence and its original handoffs. The [composition design](../product/capabilities/composition/composition.design.md) owns current behavior. The [release guide](release.guide.md) covers package checks.

## Accepted scope and provenance

The December 7, 2026 WorkLogiq alignment report and maintainer response authorize bounded authored-byte preservation and canonical target mapping for Stavel philosophy composition. The [composition contract](../../../docs/public/composition.guide.md) remains the executable behavior owner. No individual stories are generated for this initiative.

This implementation is AI-authored from those accepted requirements. Its transformation choices require source review; deterministic hash preflight and fixtures verify concrete behavior rather than establishing semantic policy fidelity. Stavel continues to own detecting unexpected managed-region edits, semantic reconciliation, journaling and recovery. mdcomposer does not gain transactional writes or network access.

## PLAN and ownership

The primary coordinator owns branches, public API contracts, dependency versions, manifests, lockfiles and integration. The M1 implementation specialist owns composition/parser implementation, focused composition/distribution fixtures and this contract/evidence update. A fresh specialist must review the actual diff and rerun affected checks before integration acceptance.

1. Reproduce authored-byte loss and absent mapping with fixtures before implementation.
2. Refresh managed marker spans without whole-document newline conversion or whitespace trimming; retain UTF-8 BOM offsets and unselected operation regions.
3. Expose the approved library `targetMap` while retaining import source identity, existing AST/resource/containment guarantees, full-plan refusal and stale-source checks.
4. Qualify nested mapping, projected canonical targets, CRLF/LF/mixed documents, repeat application and installed/relocated runtime behavior.
5. Record actual verification and remaining independent review/release work.

## December 9 local governance cutover

The ecosystem-cutover brief authorizes a lightweight repository-owned Stavel configuration while preserving this library's npm workflow, descriptive source suffixes, typed documentation, separate test layout and mdcomposer skill ownership. Configuration-only topics select those existing conventions and encoding checks; no Stavel runtime dependency, framework baseline, application architecture, hook activation or additional installed skill is introduced.

AI-assisted policy mapping warning: these topic selections are nondeterministic agent judgments from the user's December 9 brief and existing AGENTS instructions. The concrete configuration diff and checks support those selections; deterministic configuration validation does not establish semantic authority. New policy is outside the package's explicit file membership and leaves the runtime version unchanged.

Observed verification: `npm run check` passed typecheck and all 60 tests, including packed offline installation and relocated skill operation. `node dist/mdcomposer.cli.cjs lint --root . --input README.md --input AGENTS.md --input docs --input skills` passed after the instruction update. The source-built Stavel `lintRepository` operation resolved the canonical topics, selected exactly doc-naming/encoding/source-naming and returned no diagnostics. Root integration still owns qualification against the final packed Stavel artifact and installed CLI identity. Clean source at commit 2cd412df2f49c6a28e181091ff1a1e9e4aceccff rebuilt byte-identical ESM, CommonJS and CLI artifacts to Stavel's pinned platform.1 dependency archive.

## Acceptance and verification

Authored bytes outside generated spans remain exact on initial insertion and refresh. Mapping affects inherited parsed destinations once, preserves query/fragment/provenance semantics, refuses invalid identities without writes, and validates against projected canonical headings. Existing mapped files participate in saved-plan hash checks. Existing composition, preflight, public/private separation and resource limits remain required.

The initial targeted run reproduced six failures against the prior implementation: authored include/embed bytes, existing index/navigation bytes, first metadata/navigation insertion, imported canonical mapping, staged nested mapping and invalid-map refusal. Subsequent fixtures additionally cover existing mixed marker boundaries, unselected operation preservation, BOM link offsets, stale canonical targets, projected headings, chained maps and unselected symlink targets.

On December 7, 2026, `npm run check` passed TypeScript validation and all 52 tests on Windows with Node 20.19.6, with no skipped tests. The distribution tests exercised the new byte-preservation and mapping behavior from an offline-installed npm tarball, and byte-preserving composition from the relocated standalone skill. Maintained Markdown validation passed with `node dist/mdcomposer.cli.cjs lint --root . --input README.md --input AGENTS.md --input docs --input skills`.

Fresh independent source review reproduced one defect: an unselected nested import directive incorrectly followed the canonical link map. A failing regression established the source-selection change before correction. Composition now uses internal parser routing that maps ordinary link destinations while only relocating import directives; the existing public rebasing helper retains its established source-move behavior. Final post-correction verification is recorded below before integration. Linux/other Node matrix execution is not claimed. The package version and vendored artifact identity remain coordinator-owned; no npm publication is performed by this slice.

Post-correction `npm run check` passed TypeScript validation and all 53 tests with zero skips, including the new import-selection regression. Maintained Markdown lint and `git diff --check` also passed. The independent reviewer must verify this correction before coordinator artifact integration.

## M1.1: Read-only accepted-region identities

The coordinator selected a bounded prerequisite for Stavel's last-accepted generated-region checks: expose `inspectImportRegions(contents)` from the existing mdcomposer marker reader. The approved public interface is coordinator-owned. Implementation owns the shared reader, inspection wrapper, fixtures and contract update; no second marker/composition parser, filesystem/network effects or semantic policy reconciliation is introduced. The earlier qualified `0.1.1-platform.0` artifact remains separate from this source increment; its successor is selected centrally after independent review.

The plan is to establish exact marker-inclusive UTF-8 digests over original BOM-aware JavaScript string spans, preserve code/prose contexts, return ordered identities, and return no partial identities after malformed markers. Tests first reproduced the absent helper and two existing reader defects: malformed standalone `mdcomposer:include:begin` syntax was silently ignored, while importing source containing inline prose marker examples removed the authored text between them. The shared AST reader now ignores authored inline/fenced/indented examples and refuses malformed recognized standalone machine markers; nested/mismatched/unclosed protections remain.

New fixtures cover marker/body edits, authored outside edits, BOM/CRLF/non-ASCII offsets, ordered regions, code/prose context, malformed/nested/mismatched/incomplete markers, no partial results, and a pure read-only operation with filesystem methods set to fail if invoked. The offline installed-tarball fixture also exercises inspection against composed output. Post-change validation results are recorded before handoff.

The coordinator additionally selected optional association with the nearest preceding standalone include/embed directive of the same kind, separated only by whitespace. A single extracted directive AST matcher now serves composition and inspection; the inspector uses the same parsed tree for region and directive inspection. Association returns original offsets and the same trimmed target, leaving orphan regions without an owner pointer for the migration host to reject. No source path is resolved or loaded. Tests first reproduced absent association, then cover BOM/CRLF/non-ASCII offsets, include/embed targets, nearest-match behavior, wrong kinds, code/prose contexts and intervening authored text.

Final M1.1 author verification on Windows/Node 20.19.6: `npm run check` passed TypeScript validation and all 60 tests, with zero skips. The offline-installed packed consumer exercised exact region digests and directive association. Maintained Markdown lint and `git diff --check` passed. Fresh independent review, successor-artifact selection/pinning and Linux matrix qualification remain pending; these checks do not claim Stavel adoption/update safety is implemented.

## Integrated checkpoint — December 8, 2026

The earlier M1.1 author handoff above is historical. Implementation and fresh independent source review are qualified: all 60 cases passed on Windows and all 60 passed on Linux, with zero skips. The December 8 resume audit compared all 23 maintained files against the retained Linux input snapshot and found exact byte matches. A bounded fresh packed review also passed authored BOM and mixed CRLF/LF preservation on insertion and refresh, canonical target mapping with unselected import retention, exact region inspection and whole-plan stale-source refusal. These checks reuse the completed matrices; they do not replace semantic policy or product acceptance.

Stavel now selects and vendors the reviewed, unpublished `0.1.1-platform.1` successor. Its archive is 933,032 bytes across 20 files, SHA-256 `9b26cd31ff5d0df2c51991893542d09684ffc69f0c0d688d1230be6b9b1fef02`; its package-lock integrity and current composer/parser source-map bytes match. The older `0.1.1-platform.0` remains a distinct retained historical/recovery input. No npm publication or immutable upstream release is claimed for either candidate.

This historical reconciliation is AI-authored judgment based on the approved alignment and exact source/artifact review. Implementation is complete; the next action is primary review and scoped delivery of the existing `feat/platform-composition-contract` changes, followed by global M8 and consumer acceptance reconciliation. Historical failures, review checkpoints and source provenance remain intact. Branch delivery, public publication and product acceptance are separate gates; this update authorizes no public release.

## Delivery reconciliation

The composition changes reached develop through PR 1, merge f5ec7ab. The earlier branch-delivery next step is superseded. Consumer acceptance and publication remain separate. The December 19 review uses nondeterministic reconstruction from commit ancestry and the composition contract. Check the authoring sequence, link and fragment diagnostics, audience refusals and preservation of manual content. Keep publication and asset authorization with the host.

The mixed-audience dry run attempted to navigate excluded tasks to nonexistent indexes. Reproduce with both audiences, reject hidden links and excluded output, then repeat the public preview against the repository. Keep all-audience validation intact and do not rewrite existing manual indexes.

Independent review identified stale managed content in public projections and changes to excluded in-place destinations. Follow the [audience-specific contract](../../../docs/public/composition.guide.md#audience-specific-staging). First reproduce orphan, mismatched, skipped and failed imports, stale navigation and excluded destinations. Reuse the AST marker reader and existing refresh paths. Require empty public changes on refusal and unchanged author files. Exercise a legitimate refresh, existing partial all-audience behavior, TypeScript checks, distribution tests and documentation lint before integration.

Three new regression cases failed before correction, including an implicitly discovered index outside the explicit input list. The planner now selects both in-place and staged destinations, checks existing public managed spans before refresh and withholds public changes on errors. An independent reviewer repeated 13 probes against the rebuilt distribution and reported no leaked test payloads or excluded-page writes. After an additional defensive check for inspection diagnostics, Windows Node 24.22.3 passed `npm run check` with all 64 tests and no skips, including offline package installation and relocated skill execution. The repository public preview planned six changes without applying them. Asset approval, downstream publishing and a new package release remain separate.

## Repository navigation and verification

This standalone distribution combines a library, CLI and relocatable skill. Keep the package root as their common release boundary. Source under src implements the contract. Scripts build and verify this checkout. Tests exercise built entry points as a consumer would. The skills directory owns the portable workflow. Product-specific organization choices stay outside the composition algorithm.

For repository changes, classify additions by consumer, update the nearest owner guide and check the root navigation. A second independently consumed tool would need a separate interface, packaging decision, compatibility policy and installed tests. Do not invent a workspace around a single package. Keep maintainer scripts and tests outside the tarball. Run the distribution suite, inspect its file list and exercise the exported skill without source files. Review links and examples against the current build. These are local checks, independent of consumer directory conventions.
