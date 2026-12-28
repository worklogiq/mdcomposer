# Qualify and verify an npm release

<!-- mdcomposer:meta
title: "Qualify and verify an npm release"
kind: guide
state: draft
audience: internal
owner: mdcomposer
updated: 2026-12-25
-->

Release maintainers qualify one immutable archive for the CLI, TypeScript library and portable skill. The [product contract](../product/mdcomposer.product.md) defines scope. The [composition guide](../../public/composition.guide.md) defines behavior. Keep version choices, approvals and receipts with the owning TASK and issue.

## Select the candidate

1. Obtain the maintainer's version and intended dist-tag. Update the [manifest](../../../package.json), root lockfile entries, installation examples and [release notes](../../public/changelog.overview.md) together in a reviewed PR. Use a distinct version for changed public content. Preserve existing vendored pins, archives and rollback references until their owners qualify replacements.
2. Start in a clean checkout of the reviewed main revision. Record the full commit, Node and npm versions. Check automatic Windows and Linux jobs for supported Node majors. Run `npm ci`, `npm run check` and the [maintained Markdown checks](../../../AGENTS.md). Review README examples against the CLI help.
3. With the qualified Stavel distribution, run `stavel inspect`, `lint`, `status`, `work list` and `check`, each as a Stavel command with `--target .`. Verify the selected local policy and work record. Qualify the installed Stavel runtime and configuration resolver separately if they changed. The npm package must work without Stavel.

## Bind the packed bytes

Use a fresh shell without a pre-existing receipt variable. Choose a fresh destination outside the clean build checkout. In PowerShell set `$dir` to its absolute path and run from the checkout. Keep receipts outside Git. The test suite consumes the retained archive when the environment variable is present.

```powershell
$metadata = npm pack --json --pack-destination $dir
if ($LASTEXITCODE) { throw 'Packing failed' }
$receipt = Join-Path $dir 'pack.json'
[IO.File]::WriteAllText($receipt, ($metadata -join "`n"), [Text.UTF8Encoding]::new($false))
$pack = (Get-Content -Raw $receipt | ConvertFrom-Json)[0]
$archive = Join-Path $dir $pack.filename
Get-FileHash -Algorithm SHA256 -LiteralPath $archive
$env:MDCOMPOSER_PACK_RECEIPT = $receipt
try {
  npm run check
  if ($LASTEXITCODE) { throw 'Archive qualification failed' }
} finally {
  Remove-Item Env:MDCOMPOSER_PACK_RECEIPT
}
```

Record filename, size, SHA-256, npm integrity and inventory with the revision. Verify the SHA-512 digest independently and compare every archive path and byte with its approved build input. Reject extra files, stale declarations, internal documents, secrets, caches, private dependencies and unexpected lifecycle hooks. Compare bundled inputs to notices and license files using [build logic](../../../scripts/build.tool.js), [provenance](mdcomposer-provenance.overview.md) and [MIT terms](../../../LICENSE).

## Exercise independent consumers

- Check the [installed package suite](../../../tests/distribution.test.cjs) against the receipt. Install offline in a clean project, exercise the CLI shim, strict NodeNext TypeScript with compatible Node types in both module modes, run the compiled consumers, and exercise dynamic import from CommonJS eval and stdin. Inspect errors and exit codes.
- Check preview, authored bytes, repeat composition, mapped links and refusal on conflicts. Relocate the exported skill and run its CLI without npm or checkout dependencies. Compare exported guides, license and manifest.
- Follow the [bundle guide](../../public/bundles.guide.md) with an explicit list of approved pages, content version and revision. Build twice in disjoint fresh directories, compare all bytes, verify and transform. Repeat from installed guides. Test historical schema-1 input and independently read the resulting bundle. Keep the verified documentation edition separate from the npm archive.

## Publication and closure

Stop for separate approval. Recheck the exact archive digests, npm identity, scope permissions, authentication, unused version, registry and dist-tag immediately before publishing. Never record credentials. If inputs change, repeat qualification for the new candidate. A later docs branch does not change what the original receipt covers.

Only an authorized maintainer may publish the verified tarball with public access to the approved registry and tag. Compare the actual version, dist-tag, integrity, downloaded bytes and inventory. Repeat runtime, declaration, CLI and skill checks from a new registry installation. On ambiguous failure, inspect registry state before retrying. Record the receipt and verification evidence before closing the TASK and issue. Adoption and retirement of historical dependencies belong to each consumer.
