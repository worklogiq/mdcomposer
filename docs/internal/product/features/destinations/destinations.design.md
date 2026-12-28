# Destination transformations

<!-- mdcomposer:meta
title: "Destination transformations"
kind: design
state: draft
audience: internal
owner: destinations
updated: 2026-12-25
-->

## Contract and context

A publisher may know a static URL policy or receive opaque route and anchor IDs. Use the [destination guide](../../../../public/destinations.guide.md) to select a data-only mapping. The [portable edition](../../capabilities/distribution/distribution.design.md) stays authoritative.

## Data flow and responsibilities

[Transformations](../../../../public/destinations.guide.md) consume a verified bundle and emit Markdown, assets and `routes.json`. The original portable manifest stays with the original bytes. Rewrites can move every later offset. A publisher should resolve its outline and heading inventory before rewriting or rederive positions from the output. Keep the portable bundle as the source for independent destinations and rollback.

## Required mechanisms and alternatives

Read and verify the closed inventory first. Resolve each parsed use against its original document and inventory, then apply the mapping to the concrete destination span. For a linked image, map the attachment and outer document link independently. Preserve code examples, surrounding prose, titles and supported query semantics. Text substitution would also change unrelated examples. Host-specific routing stays outside the parser.

## Compatibility and operation

Preview the proposed routes and rewrites. Reject missing routes, unsafe destinations, conflicting output and source overlap. Recheck the verified input before writing. Diagnose at the bundle location because no private source map travels with the release. The host must create actual routes and matching anchors. Recover by regenerating a fresh derivative from the unchanged edition.

## Verification and slices

[Destination tests](../../../../../tests/destination.test.cjs) exercise static and mapped routes, nested images, references and independent outputs. [Target tests](../../../../../tests/targets.test.cjs) check use-site consistency across validation, bundling and transformation. Check identical second output and byte preservation of the input.
