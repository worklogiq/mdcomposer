# Portable documentation distribution

<!-- mdcomposer:meta
title: "Portable documentation distribution"
kind: design
state: draft
audience: internal
owner: distribution
updated: 2026-12-25
-->

## Contract and context

Ship a reviewed edition to multiple readers without distributing the authoring repository. The [bundle guide](../../../../public/bundles.guide.md) owns the public configuration and schema fields. A staged Markdown tree alone can still depend on unselected pages or external assets.

## Data flow and responsibilities

The [bundle contract](../../../../public/bundles.guide.md) requires an explicit document list, positive public selection and declared assets. The default boundary is `docs/public`. Acquire sources relative to that boundary when building a bundle. The planner accepts existing local provenance in either boundary-relative or exact project-prefixed form. An unrelated prefix must fail. Local imported pages need selection, missing indexes may be generated, and the lock and cache stay outside the inventory.

The [schema](../../../../../src/bundle.types.ts) binds a product, version, revision and entry to ordered documents, parent navigation, ordered final headings, optional TOC spans, context mappings and hashed files. Navigation order follows selection, asset IDs and mapping keys are sorted, and the producer inserts no clock or machine path. Determinism assumes identical inputs, options, ordering and implementation. External links can still require connectivity.

[Composition](../composition/composition.design.md) returns the in-memory public projection. Strip only owned authoring spans. Keep prose and literal examples. Build headings and links from published text. Resolve images, attachments and links against declared inventory members. Reject missing or ambiguous targets and invalid contexts before distribution writes. A digest computed after an accidental deletion cannot demonstrate content preservation.

## Required mechanisms and alternatives

The reader reconstructs the manifest and compares it deeply, then checks directory membership. An extra field in an otherwise identical manifest was refused. **Treat schema 1 as closed.** Even a parser change that alters slugs, titles or offsets can invalidate a historical bundle. Retain a frozen schema-1 fixture and its expected interpretation across releases. Changes to serialized meaning require an explicit reader strategy and a new schema version when incompatible. Keep release authentication, expected product/version/digest matching and bounded archive extraction with the host before it trusts the directory.

The article path is its document ID. Renames change identity. Use ordered final heading text, depth and slug for anchors. Validate rendered headings and scope IDs and references together. Use the half-open UTF-16 TOC range on the original decoded text for the selected outline. Render it once. Absence means there is no generated outline. Rebuilding from every heading loses selection and suppression.

## Compatibility and operation

An asset has a default path and digest with optional named variants. Each variant has its own path and digest. Alt text stays with the image use. The host validates media types, required combinations, theme and fallback. Fail closed on denial or integrity failure. A context resolves to a page and optional fragment. Portable schema 1 and application Help schema 1 have different contracts. The adapter owns authorization, route lookup and presentation.

Keep the last verified edition during replacement. Reject conflicting existing output and retry interrupted builds in a fresh directory. [Destination mapping](../../features/destinations/destinations.design.md) produces independent derivatives.

## Verification and slices

The [frozen fixture](../../../../../tests/fixtures/schema-1/manifest.json) is deliberately authored. Preserve its bytes and expected interpretation across parser changes. [Compatibility tests](../../../../../tests/reader-compatibility.test.cjs) check malformed inventory, identities, selected outlines and future schemas. [Bundle tests](../../../../../tests/bundle.test.cjs) relocate a real edition and exercise independent reading. Verify repeated output and compare expected prose separately.
