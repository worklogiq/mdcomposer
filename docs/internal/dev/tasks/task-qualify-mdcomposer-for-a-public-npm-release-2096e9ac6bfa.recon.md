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
| status | `"planned"` |
| phase | `"planning"` |
| mode | `"TASK"` |
| implementationStatus | `"not-started"` |
| outcome | `"Prepare an owner-reviewed, reproducible public release candidate from the integrated mdcomposer source with verified package, type, documentation, and installed-skill behavior."` |
| acceptance | `["Choose and record a final version against the package contract, and exercise one real packed artifact in ESM and CommonJS runtime and strict TypeScript consumers using the supported resolution modes.","Identify the exact artifact inventory and applicable bundled dependency notices. Preserve licenses and provenance, and qualify any obsolete vendored-candidate retirement with the owning consumers and their retention requirements.","Verify public documentation, relocated portable skill, and configured nonframework Stavel checks through the qualified Stavel runtime; retain clear boundaries around separately authorized publication.","After separate authorization, publish the approved npm version and verify registry identity, integrity, dist-tag and fresh-consumer behavior."]` |
| nextAction | `"Review the existing pack fixtures and select a clean candidate revision and version with the maintainer; then run pack inventory and ESM/CommonJS declaration preflight. The Stavel-specific check awaits upstream package and installed-runtime qualification."` |
| blockers | `[]` |
| history | `[{"at":"2026-12-09T10:30:50.494Z","operation":"update","changes":{"nextAction":"Review the existing pack fixtures and select a clean candidate revision and version with the maintainer; then run pack inventory and ESM/CommonJS declaration preflight. The Stavel-specific check awaits upstream package and installed-runtime qualification."}},{"at":"2026-12-09T10:34:34.334Z","operation":"update","changes":{"story":"../mdcomposer-public-release-qualification.story.md"}},{"at":"2026-12-09T10:40:42.330Z","operation":"update","changes":{"acceptance":["Choose and record a final version against the package contract, and exercise one real packed artifact in ESM and CommonJS runtime and strict TypeScript consumers using the supported resolution modes.","Identify the exact artifact inventory and applicable bundled dependency notices. Preserve licenses and provenance, and qualify any obsolete vendored-candidate retirement with the owning consumers and their retention requirements.","Verify public documentation, relocated portable skill, and configured nonframework Stavel checks through the qualified Stavel runtime; retain clear boundaries around separately authorized publication.","After separate authorization, publish the approved npm version and verify registry identity, integrity, dist-tag and fresh-consumer behavior."]}}]` |
| capture | `{"schemaVersion":1,"fingerprint":"678353d043914ebb3d40af69382b4289403c763d1379c8643c3de01155d45a42","ownerId":"mdcomposer","source":"user:2026-12-09:cross-repository-audit-findings","capturedAt":"2026-12-09T10:30:02.006Z","requestId":"audit-20261209-mdcomposer-public-release"}` |
| ownerId | `"mdcomposer"` |
| recordType | `"capture"` |
| story | `"../mdcomposer-public-release-qualification.story.md"` |
<!-- /stavel:work -->

## Repository story

[Public release qualification story](../mdcomposer-public-release-qualification.story.md). The story records the package, declarations, documentation and portable skill acceptance, including the dependency on qualified Stavel tooling.
