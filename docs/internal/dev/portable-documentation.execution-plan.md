# Portable documentation delivery

<!-- mdcomposer:meta
title: Portable documentation delivery
kind: execution-plan
state: draft
audience: internal
owner: mdcomposer
-->

The [current design](../product/mdcomposer.design.md) owns architecture. The [retrospective](portable-documentation-architecture.overview.md) preserves the baseline observations. Issues #7 through #11 and #13 were delivered. The sequence below records the original plan.

The GitHub issues supply acceptance criteria. This plan selects direct design to implementation with independent contract review, followed by review of the actual changes. Keep each PR usable on its own. Run the repository checks and maintained links, Stavel lint and targeted refusal tests at each step. Check automatic CI before merge. A failed slice leaves the previous version usable. Revert by PR if needed, preserving ancestry.

1. [Integration](https://github.com/worklogiq/mdcomposer/issues/13). The initial push already targeted develop. No separate main history or documented reason for that choice was found. Start main at the reconciliation merge, keep develop, check default checkout, PR targeting and CI. Preserve historical references.
2. [Excerpts](https://github.com/worklogiq/mdcomposer/issues/10) and [page outlines](https://github.com/worklogiq/mdcomposer/issues/11). Retain whole imports, section slugs, directory indexes and managed region ownership. MenuLogiq's embed stub and directory navigation provide no competing named region syntax. Parse standalone comment pairs outside examples, reject ambiguous selection, and index final composed headings once. Test reference definitions, duplicates, manual prose, audience, cycles and repeat refresh.
3. [Sources](https://github.com/worklogiq/mdcomposer/issues/7). Separate explicit acquisition from offline composition. Bind exact allowed paths to resolved revisions and digests. Test adapter denial, stale locks, nested paths, cycles and offline replay. Credentials belong only to the selected acquisition request.
4. [Distribution](https://github.com/worklogiq/mdcomposer/issues/8). Compose an approved public tree and validate its closure before emitting a new immutable inventory and relative files. Staging alone leaves external assets behind. Test isolated readers, headings, variants, contexts, tampering, repeat builds and rollback. A release owner retains each verified version.
5. [Destinations](https://github.com/worklogiq/mdcomposer/issues/9). Derive independent static and explicit mapping outputs from verified inventory. Resolve parsed targets first, then format URLs. Preview and preflight all rewrites. Test code, queries, encoded paths, missing mappings and unmodified inputs.
6. [Qualification](https://github.com/worklogiq/mdcomposer/issues/2). Make public guides canonical and stage the skill from them. Inspect package closure, attribution and declarations. Install the exact archive into clean consumers and exercise both module modes and CLI workflows. Publication, tags, signing and registry adoption remain separate.

## Accepted hardening scope

Retain the architecture reviewed at bb46e89. Integrate independently reviewed fixes for projected structure and authored controls, shared link roles, source locations and total expansion cost. Qualify source and reader heading identity, selected TOC spans and an immutable schema-1 fixture against that behavior. Keep presentation and authorization with the consumer. Prepare 0.2.0 only after reconciling these contracts. Use the [release guide](release.guide.md) to test the exact archive at the integrated revision. Retain the earlier candidate separately.

### Integrated outcome

PRs [23](https://github.com/worklogiq/mdcomposer/pull/23) through [30](https://github.com/worklogiq/mdcomposer/pull/30) integrated the design baseline, traversal limits, boundary protection, target roles, reader compatibility, diagnostic tracing, release preparation and dynamic import repair. The [release TASK](tasks/task-qualify-mdcomposer-for-a-public-npm-release-2096e9ac6bfa.recon.md) owns the remaining registry work.

### Expansion cost

With projected boundary checks and source tracing integrated, the same depth 4, 6 and 8 medians were 48, 137 and 506 ms with unchanged sizes. A depth-20 probe stopped at the default 4,096-import budget with no changes. This limits traversal work independently of output size. These budgets do not impose a process memory or elapsed-time limit.

Use a chain of numbered files starting at 0.md. Each file contains two standalone includes of the next file, each followed by two LF characters. The leaf is empty. Plan only 0.md with the include operation, warm once and take the median of three runs. On Windows with Node 20.19.6 the baseline medians for depths 4, 6 and 8 were 76, 219 and 749 ms. With plan-local reuse of stripped bodies, digests and audiences they were 40, 131 and 446 ms in the isolated change. Output sizes were unchanged at 388, 484 and 868 bytes. These observations motivate reuse within one immutable source snapshot. Do not cache expanded passages across contexts or assert timings in CI. Test exact edge and byte limits, stale input changes and refusal before writes.
