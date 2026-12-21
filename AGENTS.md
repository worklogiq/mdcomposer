# mdcomposer contributor instructions

Read the [composition contract](skills/mdcomposer/references/composition.guide.md) and [provenance](docs/internal/dev/mdcomposer-provenance.overview.md) relevant to the task.

Preserve manual prose and metadata, explicit consumer roots, local-only execution, preview behavior, source-hash checks and whole-plan conflict preflight. Parser correctness must cover actual Markdown AST behavior, including reference links and heading fragments. Keep policy vocabularies and application paths in consumer configuration.

Source files use descriptive role suffixes, documents use `<topic>.<doc-kind>.md`, and host-defined names such as `AGENTS.md`, `SKILL.md`, `README.md`, `index.ts` and package manifests retain their required spelling.

The optional Stavel tooling policy is selected through [.stavel-config/stavel.config.json](.stavel-config/stavel.config.json), with explicit local taxonomy and tooling topics and no framework baseline. It checks the conventions above without introducing application architecture, package-manager changes or a Stavel dependency into this package's distribution. Run `stavel lint --target .` using the qualified local Stavel iteration alongside the existing mdcomposer checks. The composition contract and repository instructions remain the normative authority.

Run `npm run check` for code changes. Check maintained Markdown links with `node dist/mdcomposer.cli.cjs lint --root . --input README.md --input AGENTS.md --input docs --input skills`. Exercise changed commands and refusal paths. Publishing, merging, and pushing to main require explicit task authorization.

## Verification handoff

Keep reviewed composition inputs, expected outputs and compatibility fixtures.

Report checks, results and limits to the maintainer. Keep reproducible procedures and durable findings with their owners. Preserve required acceptance records, curated assets and governed evidence. Routine completion reports and raw captures stay out of Git. Use ignored runner outputs or a unique run under root `.verification/`. Clean up only resources created by that run on success. Never follow links or junctions or sweep shared storage. Identify safely retained failure diagnostics and requested evidence in the handoff.
