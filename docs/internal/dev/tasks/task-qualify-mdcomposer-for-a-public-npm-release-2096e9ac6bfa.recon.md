# Qualify mdcomposer for a public npm release

<!-- mdcomposer:meta
title: "Qualify mdcomposer for a public npm release: Actionable task"
kind: recon
state: draft
audience: internal
owner: "repository-maintainer"
updated: 2026-12-09
externalIssues: [{"provider":"github","id":"2","url":"https://github.com/worklogiq/mdcomposer/issues/2","relationship":"tracks"}]
-->

## Original request

<pre>Reconcile the audit findings on the public npm release candidate, ESM and CommonJS declarations, packed consumers, package membership and third-party attribution, obsolete candidate dependencies, completed Stavel configuration, public documentation, and portable skill delivery.</pre>

## Intended outcome

Prepare an owner-reviewed, reproducible public release candidate from the integrated mdcomposer source with verified package, type, documentation, and installed-skill behavior.

## Acceptance

- Choose and record a final version against the package contract, and exercise one real packed artifact in ESM and CommonJS runtime and strict TypeScript consumers using the supported resolution modes.
- Identify the exact artifact inventory and applicable bundled dependency notices. Preserve licenses and provenance, and qualify any obsolete vendored-candidate retirement with the owning consumers and their retention requirements.
- Verify public documentation, relocated portable skill, and configured nonframework Stavel checks through the qualified Stavel runtime; retain clear boundaries around separately authorized publication.

## Source and next action

user:2026-12-09:cross-repository-audit-findings

Captured: 2026-12-09T10:30:02.006Z.

Review the outcome and acceptance, then select authorized execution. Capability work owns lifecycle state; capture alone does not authorize implementation or external issue creation.

<!-- stavel:task
{
  "schemaVersion": 1,
  "id": "task-qualify-mdcomposer-for-a-public-npm-release-2096e9ac6bfa",
  "title": "Qualify mdcomposer for a public npm release",
  "originalText": "Reconcile the audit findings on the public npm release candidate, ESM and CommonJS declarations, packed consumers, package membership and third-party attribution, obsolete candidate dependencies, completed Stavel configuration, public documentation, and portable skill delivery.",
  "source": "user:2026-12-09:cross-repository-audit-findings",
  "capturedAt": "2026-12-09T10:30:02.006Z",
  "capabilityId": "mdcomposer",
  "ownerId": "mdcomposer",
  "requestId": "audit-20261209-mdcomposer-public-release",
  "outcome": "Prepare an owner-reviewed, reproducible public release candidate from the integrated mdcomposer source with verified package, type, documentation, and installed-skill behavior.",
  "acceptance": [
    "Choose and record a final version against the package contract, and exercise one real packed artifact in ESM and CommonJS runtime and strict TypeScript consumers using the supported resolution modes.",
    "Identify the exact artifact inventory and applicable bundled dependency notices. Preserve licenses and provenance, and qualify any obsolete vendored-candidate retirement with the owning consumers and their retention requirements.",
    "Verify public documentation, relocated portable skill, and configured nonframework Stavel checks through the qualified Stavel runtime; retain clear boundaries around separately authorized publication."
  ]
}
-->

<!-- stavel:work v1 -->
| Field | Value |
| --- | --- |
| id | `"task-qualify-mdcomposer-for-a-public-npm-release-2096e9ac6bfa"` |
| title | `"Qualify mdcomposer for a public npm release"` |
| workType | `"task"` |
| status | `"blocked"` |
| phase | `"verification"` |
| mode | `"REVIEW"` |
| implementationStatus | `"complete"` |
| outcome | `"Prepare an owner-reviewed, reproducible public release candidate from the integrated mdcomposer source with verified package, type, documentation, and installed-skill behavior."` |
| acceptance | `["Choose and record a final version against the package contract, and exercise one real packed artifact in ESM and CommonJS runtime and strict TypeScript consumers using the supported resolution modes.","Identify the exact artifact inventory and applicable bundled dependency notices. Preserve licenses and provenance, and qualify any obsolete vendored-candidate retirement with the owning consumers and their retention requirements.","Verify public documentation, relocated portable skill, and configured nonframework Stavel checks through the qualified Stavel runtime; retain clear boundaries around separately authorized publication.","After separate authorization, publish the approved npm version and verify registry identity, integrity, dist-tag and fresh-consumer behavior."]` |
| nextAction | `"Review and integrate the engineering foundation and local release corrections. Qualify the final main archive using docs/internal/dev/release.guide.md. Confirm publisher rights before requesting approval. After authorized publication verify registry identity, tag, contents, integrity and fresh consumer behavior before closing #2."` |
| blockers | `["Corrective changes require reviewed integration, the supported CI matrix and final main archive comparison.","Separate publication authorization and confirmation of npm identity, scope rights, version availability and dist-tag remain outstanding."]` |
| history | `[{"at":"2026-12-09T10:30:50.494Z","operation":"update","changes":{"nextAction":"Review the existing pack fixtures and select a clean candidate revision and version with the maintainer; then run pack inventory and ESM/CommonJS declaration preflight. The Stavel-specific check awaits upstream package and installed-runtime qualification."}},{"at":"2026-12-09T10:34:34.334Z","operation":"update","changes":{"story":"../mdcomposer-public-release-qualification.story.md"}},{"at":"2026-12-09T10:40:42.330Z","operation":"update","changes":{"acceptance":["Choose and record a final version against the package contract, and exercise one real packed artifact in ESM and CommonJS runtime and strict TypeScript consumers using the supported resolution modes.","Identify the exact artifact inventory and applicable bundled dependency notices. Preserve licenses and provenance, and qualify any obsolete vendored-candidate retirement with the owning consumers and their retention requirements.","Verify public documentation, relocated portable skill, and configured nonframework Stavel checks through the qualified Stavel runtime; retain clear boundaries around separately authorized publication.","After separate authorization, publish the approved npm version and verify registry identity, integrity, dist-tag and fresh-consumer behavior."]}},{"at":"2026-12-25T10:29:31.269Z","operation":"update","changes":{"blockers":["Separate maintainer authorization and npm publisher permission confirmation required before publication."],"story":null,"nextAction":"Review the 0.2.0 receipt at https://github.com/worklogiq/mdcomposer/issues/2#issuecomment-8062702055 and follow docs/internal/dev/release.guide.md. Recheck authorization, scope, unused version and dist-tag. After approval publish only the verified tarball, compare registry identity, tag, contents and integrity and repeat clean consumer tests before closing #2.","status":"blocked","implementationStatus":"complete","mode":"REVIEW","phase":"verification","qualification":"Engineering and local archive qualification complete at 07e4d33bc45a5f7b5e2364148059612666bf29e4. All 108 tests and eight main CI jobs passed. The 1daf85f archive is superseded. No publication, registry verification or downstream retirement performed."}},{"at":"2026-12-27T22:59:03.299Z","operation":"update","changes":{"nextAction":"Review and integrate the engineering foundation and local release corrections. Qualify the final main archive using docs/internal/dev/release.guide.md. Confirm publisher rights before requesting approval. After authorized publication verify registry identity, tag, contents, integrity and fresh consumer behavior before closing #2.","implementationStatus":"complete","qualification":"The 07e4d33 receipt remains historical. Do not publish it or 1daf85f. Local 0.2.0 review snapshot 125fbdebd58a1c6e91565e2b5ade7acdb072e3d08339ea2259c1842b8ec88dbb based on 2114b2a produced 398102 bytes, 52 files, SHA-256 9c3322ff4cba87c573bf475b8db38a1a7d4447dd6eb2afe62ce2e32a0482177a. On Windows Node 20.19.6 all 113 checks passed with the receipt and 110 passed directly against the installed entry points. Cross-platform results apply only to the earlier revision. No registry publication or verification.","mode":"REVIEW","blockers":["Corrective changes require reviewed integration, the supported CI matrix and final main archive comparison.","Separate publication authorization and confirmation of npm identity, scope rights, version availability and dist-tag remain outstanding."],"phase":"verification","status":"blocked"}},{"at":"2026-12-28T00:43:08.901Z","operation":"update","changes":{"nextAction":"Review and integrate the engineering foundation and local release corrections. Qualify the final main archive using docs/internal/dev/release.guide.md. Confirm publisher rights before requesting approval. After authorized publication verify registry identity, tag, contents, integrity and fresh consumer behavior before closing #2.","implementationStatus":"complete","qualification":"The 9c3322ff snapshot is superseded. Reproduced nine CLI mutations and resolved saved-plan collisions, malformed switches and command option compatibility (F01-F03). Local 0.2.0 snapshot f299c428d4e2304f9016fbde3630b6ac0a035eaa4f2a3a0f77079787b711f326 on 2114b2a778b0e7212865c265f78149f24e72b8d6 produced 399141 bytes, 52 files, SHA-256 af69b76624a1f94901587ab16dd3a906d0dbd0b3e5e97152371a1dd36cf5fb6a. Two identical packs on Windows Node 20.19.6. Receipt checks 118/118, installed tests 115/115 and independent CLI checks 64/64 including 52 unchanged refusal fixtures. Installed guides reproduce bundle and static output. No CI for this revision or registry publication yet.","mode":"REVIEW","blockers":["Corrective changes require reviewed integration, the supported CI matrix and final main archive comparison.","Separate publication authorization and confirmation of npm identity, scope rights, version availability and dist-tag remain outstanding."],"phase":"verification","status":"blocked"}}]` |
| capture | `{"schemaVersion":1,"fingerprint":"678353d043914ebb3d40af69382b4289403c763d1379c8643c3de01155d45a42","ownerId":"mdcomposer","source":"user:2026-12-09:cross-repository-audit-findings","capturedAt":"2026-12-09T10:30:02.006Z","requestId":"audit-20261209-mdcomposer-public-release"}` |
| ownerId | `"mdcomposer"` |
| recordType | `"capture"` |
| story | `null` |
| qualification | `"The 9c3322ff snapshot is superseded. Reproduced nine CLI mutations and resolved saved-plan collisions, malformed switches and command option compatibility (F01-F03). Local 0.2.0 snapshot f299c428d4e2304f9016fbde3630b6ac0a035eaa4f2a3a0f77079787b711f326 on 2114b2a778b0e7212865c265f78149f24e72b8d6 produced 399141 bytes, 52 files, SHA-256 af69b76624a1f94901587ab16dd3a906d0dbd0b3e5e97152371a1dd36cf5fb6a. Two identical packs on Windows Node 20.19.6. Receipt checks 118/118, installed tests 115/115 and independent CLI checks 64/64 including 52 unchanged refusal fixtures. Installed guides reproduce bundle and static output. No CI for this revision or registry publication yet."` |
<!-- /stavel:work -->

## Qualification evidence and remaining acceptance

The original capture above records the first three criteria. The maintained work table includes the fourth, added during backlog reconciliation. Follow the [release guide](../release.guide.md) for repeatable checks and the [proposed notes](../../../public/changelog.overview.md) for the selected version.

| Acceptance | Evidence and disposition |
| --- | --- |
| Version and consumers | 0.2.0 at [07e4d33](https://github.com/worklogiq/mdcomposer/commit/07e4d33bc45a5f7b5e2364148059612666bf29e4) passed strict TypeScript, ESM, CommonJS and dynamic loading. The eval and stdin fix superseded the earlier local build. |
| Inventory and attribution | The [exact archive receipt](https://github.com/worklogiq/mdcomposer/issues/2#issuecomment-8062702055) identifies 396,626 bytes and 52 files. Review matched installed bytes and 27 notice groups. Preserve the historical 0.1.1-platform.1 pin. Consumer retirement remains separately owned. |
| Documentation and tooling | Offline CLI, relocated skill, public bundle and configured Stavel checks passed for that revision. [Automatic checks](https://github.com/worklogiq/mdcomposer/actions/runs/51765411999) covered both operating systems. |
| Publication and verification | Open. Obtain maintainer approval and confirm npm rights. Verify the actual registry distribution and fresh installation before closing [issue #2](https://github.com/worklogiq/mdcomposer/issues/2). No authorization for a Stavel release is implied. |
