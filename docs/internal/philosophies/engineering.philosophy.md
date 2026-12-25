# Engineering a portable Markdown tool

<!-- mdcomposer:meta
title: "Engineering a portable Markdown tool"
kind: philosophy
state: draft
audience: internal
owner: mdcomposer
updated: 2026-12-25
-->

## Scope and ownership

Contributors must be able to understand, build and test mdcomposer from this repository and public dependencies. Apply these principles to the CLI, library, standalone skill and distribution. Keep application paths, language stacks, rendering, deployment and access policy with consumers.

Start from the [product outcomes](../product/mdcomposer.product.md). Give each meaningful feature a responsible capability. A service is a cohesive operation with observable behavior. Several entry points can share it. A filename does not establish a service boundary. Keep a shared decision in one design and link its callers.

## Preserve author intent

Parse real Markdown. Treat comments, code, whitespace, BOM and line endings as authored until an exact control or owned span proves otherwise. Test the expected prose independently of hashes and round trips. A second refresh must preserve it. Verify reference definitions, Unicode and duplicate headings on actual projected text.

Resolve configuration and paths at explicit boundaries. Keep consumer choices in typed inputs. Validate untrusted JSON and filesystem facts at runtime. Distinguish missing fields from invalid values. Reject unsafe paths and ambiguous ownership before mutation. Use data-only mappings for host policy. Never execute embedded instructions or treat audience labels as authorization.

Compile with strict TypeScript and NodeNext resolution. Model public inputs, plans and diagnostics explicitly. Avoid unchecked casts at I/O boundaries. Keep type exports aligned with both JavaScript entry points and verify them in a consumer with full declaration checking.

## Keep effects visible

CLI code owns parsing, help, streams and exit codes. Reusable TypeScript operations receive explicit inputs and return typed results or documented errors. Keep library calls free of process exits and terminal output. Document exceptions to parity and cover them at the actual entry point. Preserve machine-readable output and actionable original locations. Keep diagnostics free of secrets.

Help must run without project access. Keep commands noninteractive. Test explicit CLI format and audience overrides against configuration files. Preserve stdout for structured results including JSON failures. Check human-readable diagnostics, stderr on thrown errors and distinct success, refusal and argument exit codes with process tests.

State what each operation reads, writes or contacts. Normal composition must work offline. Scope credentials to a declared provider request. Acquisition preview may contact that provider. Preview writes no content. Revalidate inputs before applying edits and check the complete change set before the first write. Describe partial I/O failure honestly and preserve the last verified edition.

## Protect independent consumers

Review every dependency for necessity, licensing, public availability, runtime closure and offline impact. Inspect the packed files as well as the lockfile. Keep private material, development tools and application dependencies out of shipped code. Preserve license notices for bundled runtime code.

Review CLI behavior, TypeScript exports and declaration graphs, plan format, content versions and reader schemas independently. Keep old fixtures immutable. Require a compatibility and recovery decision for changes that reinterpret existing bytes. Measure representative repeated inputs before caching. Bound work and invalidate cached results at the input snapshot boundary.

## Evidence and enforcement

Each service needs identifiable tests of successful behavior and applicable failures or effects. Prefer real temporary roots and installed consumers. Isolate provider transport in controlled fixtures. Check preview, stale inputs, refusal without mutation, repeatability and recovery where applicable. Test public type and barrel changes through compilation and real imports. Identify gaps explicitly during review. New or changed behavior needs evidence in the same contribution. A passing aggregate suite cannot prove an unexercised boundary.

The [tooling selection](../../../.stavel-config/tooling.config.json) checks naming, encoding and selected READMEs. The [test guide](../../../tests/README.md) and [release procedure](../dev/release.guide.md) cover behavior. Review architecture, trust, licensing and user intent explicitly.

## Applicability and provenance

The maintainer requested this scope in the engineering foundation review. These proposed local principles apply public Stavel guidance on [architecture](https://github.com/worklogiq/stavel/blob/a2a134883a8200df7b9af4b592b3c611e7b5a083/docs/internal/philosophies/architecture.philosophy.md), [ownership](https://github.com/worklogiq/stavel/blob/a2a134883a8200df7b9af4b592b3c611e7b5a083/docs/internal/philosophies/capability-ownership.philosophy.md) and [CLI services](https://github.com/worklogiq/stavel/blob/a2a134883a8200df7b9af4b592b3c611e7b5a083/docs/internal/philosophies/cli-tools.philosophy.md). The separate shared CLI subject is pending. Its availability would still require an independent redistribution review. The public contributor contract is complete here. No external philosophy pack is installed or required. Reassess inheritance only for a redistributable source with a reviewable subject selection, revision, update and recovery path. Preserve local obligations when evaluating a replacement.
