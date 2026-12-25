# Qualify mdcomposer for a public npm release

<!-- mdcomposer:meta
title: "Qualify mdcomposer for a public npm release"
kind: story
state: draft
audience: internal
owner: "mdcomposer maintainers"
updated: 2026-12-09
externalIssues: [{"provider":"github","id":"2","url":"https://github.com/worklogiq/mdcomposer/issues/2","relationship":"tracks"}]
-->

## Outcome and scope

Prepare a reproducible npm release candidate for mdcomposer and verify that the same packed artifact serves Node ESM, CommonJS, strict TypeScript consumers, the CLI, and portable skill users. The maintainer selects the final version and separately authorizes publication.

## Canonical requirements and design

The [composition contract](../../../docs/public/composition.guide.md) owns API behavior and the [delivery plan](platform-composition.execution-plan.md) records the integrated composition and packed offline evidence. The [manifest](../../../package.json) retains the maintainer's candidate version. ESM and CommonJS have separate declaration graphs. Verify the exact archive in both modes. The [provenance record](mdcomposer-provenance.overview.md) and [license](../../../LICENSE) govern claims about ownership and bundled material.

## Acceptance

| Outcome | Observable acceptance | Verification |
| --- | --- | --- |
| Release identity | Maintainer selects a version, and the source revision, pack identity, and expected file inventory are reproducible. | Record the exact clean source, package version, hashes, and npm pack inventory. |
| Runtime and declarations | Both import and require consumers compile and run using the public entrypoint with the supported TypeScript resolution modes. | Use independent ESM and CommonJS fixtures against a fresh installed tarball, including declaration resolution and CLI operation. |
| Public package hygiene | Public membership and applicable bundled-dependency attribution are reviewed. Historical or obsolete candidate archives are identified and retained or retired with their dependency owners. | Audit bundled inputs, license materials, package-manager locks, and rollback references before proposing removal. |
| Documentation and skill | README examples, public command docs, relocated skill, and narrow local Stavel checks match the qualified artifact. | Validate maintained links, verify the relocated skill and packed CLI, and run the selected Stavel inspection and lint with the qualified runtime. |

## Delivery dependencies

Release qualification uses the merged mdcomposer composition contract and existing offline pack fixtures. Stavel's installed-runtime and configuration model qualification is an independent upstream dependency for the tooling check. Stavel owns its vendored dependency pins and any retirement outside this repository. Feature source, package manifests, and grants of publication authority remain with their maintainers.

Run Stavel inspect, lint, status, work list and check against this repository's selected configuration. Verify the lightweight profile without introducing a framework taxonomy. Preserve the vendored input in downstream installations until registry adoption and rollback are qualified.

## Local release preparation

1. Start with a clean checkout of the reviewed main revision and a supported Node runtime. Run `npm ci`, `npm run check`, maintained Markdown lint and the Stavel checks. Inspect automatic CI for the same revision.
2. Use `npm pack --json --pack-destination DIR` with a fresh directory outside the checkout. Record the version, Git revision, file inventory, SHA-512 integrity and SHA-256 archive digest. Compare the packaged dist entries with current runtime and declaration sources. Reject stale outputs, internal documents, secrets, caches and unapproved files.
3. Save the JSON array from npm pack as UTF-8 without BOM next to the archive. Set `MDCOMPOSER_PACK_RECEIPT` to its absolute path for `npm run check`. The [installed consumer checks](../../../tests/distribution.test.cjs) verify the archive digest and install that file offline. Unset the variable afterward. Check both strict TypeScript modes with matching Node types. Verify the CLI shim and relocated skill. Review the [public guides](../../public/index.md) and build the same bundle twice with an explicit document list, version and revision. Keep the immutable bundle separate from the npm archive.
4. The historical candidate version is also a vendored consumer pin. Select a distinct unused public version and intended dist-tag before publication. Update the manifest and lockfile together in a reviewed PR, record release notes, rerun qualification at that revision and verify npm scope permissions and registry authentication. Do not replace a previously reviewed archive under its old identity.

## Non-goals, status and next action

The selected candidate is 0.2.0. Review the [proposed release notes](../../public/changelog.overview.md). Preserve the vendored 0.1.1-platform.1 input. Permission verification, publication and registry checks remain open. Registry publication and any Stavel package release require separate authorization.

[Owning Stavel TASK](tasks/task-qualify-mdcomposer-for-a-public-npm-release-2096e9ac6bfa.recon.md).

## Future authorized publication and registry validation

Release preparation is already tracked under this identity. Verify npm ownership and publishing permissions without storing credentials. After separate maintainer authorization and candidate approval, publish the selected public version and verify registry metadata, dist-tag, package integrity and contents. Repeat the packed runtime, declaration and CLI smoke checks from a fresh registry installation. Record the actual release and receipt before closing. This capture grants no publication permission.
