# mdcomposer architecture

<!-- mdcomposer:meta
title: "mdcomposer architecture"
kind: design
state: draft
audience: internal
owner: mdcomposer
updated: 2026-12-25
-->

## Contract and context

This design describes the implementation at [07e4d33](https://github.com/worklogiq/mdcomposer/commit/07e4d33bc45a5f7b5e2364148059612666bf29e4). The [product](mdcomposer.product.md) owns outcomes. The [engineering principles](../philosophies/engineering.philosophy.md) govern changes. The maintainer selected the [existing architecture and 0.2.0 hardening scope](../dev/portable-documentation.execution-plan.md#accepted-hardening-scope) after the [retrospective](../dev/portable-documentation-architecture.overview.md). This document is proposed for review. It grants no publishing authority.

## Data flow and responsibilities

A release build enters through [CLI options](../../../src/mdcomposer.cli.ts) or [library exports](../../../src/index.ts). The command resolves the explicit root and configuration, then passes plain data to the same services available to library callers. A prior acquisition supplies local inputs. Composition derives a projection. Publication checks that projection inside a narrower boundary and builds a new inventory. A later transform reads that inventory independently.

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

The [composition design](capabilities/composition/composition.design.md) owns parsing, edits and diagnostics. The [distribution design](capabilities/distribution/distribution.design.md) owns the writer and reader boundary. Both depend on [target resolution](../../../src/link-target.service.ts). The destination service uses that resolver directly and obtains the reader and writer through the bundle module. It never calls the composer to reconstruct an edition.

## Required mechanisms and alternatives

Keep policy vocabulary, allowed inputs, audience and publishing decisions in consumer configuration. Resolve paths inside explicit roots and refuse symbolic links and junctions at filesystem boundaries. Treat configuration, saved plans and lockfiles as trusted inputs. Never grant imported text the authority to load extensions or request credentials. There is no ambient repository discovery or provider plugin execution in ordinary composition.

The authoring writer must support selected existing files. It preflights hashes before writes. The distribution writer needs immutable editions and accepts matching bytes or creates files exclusively. A single overwrite policy would lose one of these properties. Neither implementation locks out concurrent writers or guarantees rollback on I/O failure. Serialize writers, inspect interrupted changes and rebuild from known inputs.

## Compatibility and operation

- `planAcquisition` is asynchronous. A trusted host may supply a `SourceAdapter` implementing `resolve` and `read`. The current abstraction assumes owner/repository naming and a 40-character lowercase hexadecimal commit ID. It suits Git-like sources. The CLI never loads an adapter from repository code.
- `planCompose`, `lintDocuments`, `applyChanges` and `inspectImportRegions` support authoring and review. `targetMap` and byte inspection are host APIs. The CLI also owns standalone skill export. The public surface deliberately differs at those integration points.
- `bundleDocuments`, `readBundle` and `transformBundle` are synchronous Node APIs. `readBundle` returns verified file buffers. A browser needs a host adapter. A typed `DestinationConfig` lets a publisher construct a static policy or data-only mapping without a plugin loader.
- Lint and composition normally return diagnostics. Acquisition can reject its promise. Application, distribution and verification can throw. The CLI wraps failures for JSON and distinguishes refusal from argument errors. Consumers currently need both diagnostic inspection and exception handling. Preserve those return shapes while improving location and error detail.

The [CLI and library contract](../../public/composition.guide.md) covers flags, exit codes and change plans. CLI export stages the standalone skill, runtime, guides and notices for offline use. Keep ESM and CommonJS declarations in their own module graphs. The ESM runtime resolves its loader from the module URL because eval and stdin can supply pseudo-filenames. Maintain one release boundary for the CLI, library and skill. Separate packaging would require independent installation and compatibility evidence.

Version the npm API, plan format 1 and portable schema 1 independently. Content versions belong to publishers. Retain historical artifacts. Make an explicit compatibility decision before changing selector interpretation, output fields, verification semantics or schema.

## Verification and slices

Use [installed package tests](../../../tests/distribution.test.cjs) to exercise both module modes, real CLI invocation and relocated skill behavior. The [portable plan](../dev/portable-documentation.execution-plan.md) and [original delivery](../dev/platform-composition.execution-plan.md) retain the implementation sequence. Follow the [release guide](../dev/release.guide.md) for exact bytes. Stable identities, publisher integrations and browser decoding remain proposals in the retrospective.
