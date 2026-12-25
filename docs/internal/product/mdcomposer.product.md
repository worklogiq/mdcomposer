# mdcomposer product intent

<!-- mdcomposer:meta
title: "mdcomposer product intent"
kind: product
state: draft
audience: internal
owner: mdcomposer
updated: 2026-12-25
-->

## Problem and outcome

Maintainers reuse Markdown across repositories, release sites and offline applications. Copying prose by hand obscures which edition shipped. Regenerating an entire page can erase local writing. mdcomposer lets an author preview exactly which regions change and lets a release owner distribute a verified edition without giving a reader access to the source repository.

## Scope and non-goals

| Owner | User journey and observable result |
| --- | --- |
| [Composition](capabilities/composition/composition.design.md) | An author selects files, includes shared prose or a passage, and refreshes navigation. Inspect changes, correct broken references at source, apply and repeat with no further edits. |
| [Pinned acquisition](features/acquisition/acquisition.design.md) | A maintainer reviews a resolved revision before adopting it. Rebuild offline with the lock and matching bytes or stop on disagreement. |
| [Distribution](capabilities/distribution/distribution.design.md) | A release owner selects public pages and assets. Move the verified directory to an independent reader. Reject incomplete editions and retain the prior one. |
| [Destinations](features/destinations/destinations.design.md) | A publisher previews mapped links, corrects missing routes and produces independent outputs from the same verified edition. |

The CLI, TypeScript API and relocatable skill expose this product to people, build systems and agents. The host decides which content can be published, how to render it and who can read it. mdcomposer does not deploy or authorize applications.

## Existing fit

[Provenance](../dev/mdcomposer-provenance.overview.md) records the extraction. [Public guides](../../public/index.md) own supported syntax, configuration and examples. The [product design](mdcomposer.design.md) explains the mechanisms shared across those workflows.

## Success and uncertainty

An accepted build preserves authored bytes, produces actionable refusals before unsafe writes and lets an independent installation reproduce the same edition. [Release checks](../dev/release.guide.md) establish these claims for a specific artifact. A downstream renderer or newly requested schema needs its own evidence. Maintainers decide changes to scope and release approval.
