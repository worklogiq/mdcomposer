# Pinned source acquisition

<!-- mdcomposer:meta
title: "Pinned source acquisition"
kind: design
state: draft
audience: internal
owner: acquisition
updated: 2026-12-25
-->

## Contract and context

[Composition](../../capabilities/composition/composition.design.md) needs reusable cross-repository passages even when the producer moves or the network is unavailable. The [source guide](../../../../public/sources.guide.md) owns alias configuration, lock refresh and recovery commands.

## Data flow and responsibilities

[Repository sources](../../../../public/sources.guide.md) are opt-in. A configured alias selects a provider, repository, ref, exact paths and optional local link mappings. A branch or tag is a request. The lock records the resolved commit and per-path SHA-256. Cached paths contain the alias, commit and producer path. A reviewed lock plus matching bytes supplies offline composition. A missing cache can be acquired at the pin. Moving a ref requires explicit refresh. Restoring the previous configuration and lock selects the previous edition if the bytes are retained.

The built-in adapter fixes the GitHub API origin, refuses redirects and requires exact tree entries with regular-file modes. Only an exact repository match receives the explicitly supplied token. CLI authentication needs both the private repository option and the dedicated environment variable. The provider is limited to 64 requests per acquisition, 15 seconds per request, 4 MiB per tree and 1 MiB per document. Configuration permits 32 Markdown paths in total. Host-supplied adapters are trusted code and own their transport and authentication. Imported text never becomes executable configuration.

## Required mechanisms and alternatives

Only explicit acquisition, including its preview, may use the network. The asynchronous planner resolves the pin and gathers bytes. Apply checks conflicts across cache and lock changes. Composition verifies local content against the pin and fails on missing or changed input. Resolving floating refs during compose would make the same reviewed inputs depend on provider state.

## Compatibility and operation

The trust boundary includes configuration, lock and saved plans. A digest detects disagreement with a trusted pin. Replacing both lock and cache defeats that assumption. Acquisition plans contain source text, even though CLI acquisition preview displays paths and hashes. Treat caches, plans, logs and generated passages as potentially confidential. Public import requires reviewed source permission and public metadata. Linked files need their own approval. Raw HTML and remote URLs remain a reader concern.

A local link mapping changes the reader destination without broadening the producer allowlist. If the revision is no longer available, recover matching retained bytes or explicitly approve another revision. Never accept edited cache bytes by resetting their digest.

## Verification and slices

[Source tests](../../../../../tests/sources.test.cjs) exercise resolution, denial, changed pins, tampering and offline replay. Use controlled adapters and transport fixtures for credential scoping. They establish provider-boundary behavior without proving access to any live private repository.
