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

The [composition contract](../../../skills/mdcomposer/references/composition.guide.md) owns API behavior and the [delivery plan](platform-composition.execution-plan.md) records the integrated composition and packed offline evidence. The latest source branch merged into `develop` at `f5ec7ab271564c6daae985d81180388f40bd18d1`; the local [manifest](../../../package.json) still declares the candidate `0.1.1-platform.1`. Its single declaration target serves two runtime entrypoints, so the runtime pack tests alone do not settle consumption through each TypeScript module mode. The [provenance record](mdcomposer-provenance.overview.md) and [license](../../../LICENSE) govern claims about ownership and bundled material.

## Acceptance

| Outcome | Observable acceptance | Verification |
| --- | --- | --- |
| Release identity | Maintainer selects a version, and the source revision, pack identity, and expected file inventory are reproducible. | Record the exact clean source, package version, hashes, and npm pack inventory. |
| Runtime and declarations | Both import and require consumers compile and run using the public entrypoint with the supported TypeScript resolution modes. | Use independent ESM and CommonJS fixtures against a fresh installed tarball, including declaration resolution and CLI operation. |
| Public package hygiene | Public membership and applicable bundled-dependency attribution are reviewed. Historical or obsolete candidate archives are identified and retained or retired with their dependency owners. | Audit bundled inputs, license materials, package-manager locks, and rollback references before proposing removal. |
| Documentation and skill | README examples, public command docs, relocated skill, and narrow local Stavel checks match the qualified artifact. | Validate maintained links, verify the relocated skill and packed CLI, and run the selected Stavel inspection and lint with the qualified runtime. |

## Delivery dependencies

Release qualification uses the merged mdcomposer composition contract and existing offline pack fixtures. Stavel's installed-runtime and configuration model qualification is an independent upstream dependency for the tooling check. Stavel owns its vendored dependency pins and any retirement outside this repository. Feature source, package manifests, and grants of publication authority remain with their maintainers.

The Stavel 0.4.0 workspace CLI currently passes `lint`, `status`, and `work list`. Full `check` refuses the framework-only path `docs/process/development-constitution.policy.md` with “document kind needs an explicit mapping” in both the working checkout and an isolated work-only configuration. The upstream Stavel cutover owns the applicability fix. Once a qualified runtime contains it, rerun all four commands using mdcomposer's selected configuration and confirm that the structural check accepts the lightweight profile without an unused framework taxonomy.

## Non-goals, status and next action

Planned. Start from the clean integrated base, select the candidate inputs with the maintainer, and run a local pack inventory and declaration preflight. This story covers release preparation and related evidence. Registry publication and any Stavel package release require separate authorization.

[Owning Stavel TASK](tasks/task-qualify-mdcomposer-for-a-public-npm-release-2096e9ac6bfa.recon.md).

## Future authorized publication and registry validation

Release preparation is already tracked under this identity. Verify npm ownership and publishing permissions without storing credentials. After separate maintainer authorization and candidate approval, publish the selected public version and verify registry metadata, dist-tag, package integrity and contents. Repeat the packed runtime, declaration and CLI smoke checks from a fresh registry installation. Record the actual release and receipt before closing. This capture grants no publication permission.
