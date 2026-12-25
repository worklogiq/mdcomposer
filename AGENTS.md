# mdcomposer contributor instructions

Read the [composition contract](docs/public/composition.guide.md) and [provenance](docs/internal/dev/mdcomposer-provenance.overview.md) relevant to the task.

Preserve manual prose and metadata, explicit consumer roots, local-only execution, preview behavior, source-hash checks and whole-plan conflict preflight. Parser correctness must cover actual Markdown AST behavior, including reference links and heading fragments. Keep policy vocabularies and application paths in consumer configuration.

Source files use descriptive role suffixes, documents use `<topic>.<doc-kind>.md`, and host-defined names such as `AGENTS.md`, `SKILL.md`, `README.md`, `index.ts` and package manifests retain their required spelling.

The optional Stavel tooling policy is selected through [.stavel-config/stavel.config.json](.stavel-config/stavel.config.json), with explicit local taxonomy, tooling and workflow topics and no framework baseline. It checks the conventions above without introducing application architecture, package-manager changes or a Stavel dependency into this package's distribution. Run `stavel lint --target .` using the qualified local Stavel iteration alongside the existing mdcomposer checks. The composition contract and repository instructions remain the normative authority.

Run `npm run check` for code changes. Check maintained Markdown links with `node dist/mdcomposer.cli.cjs lint --root . --input README.md --input AGENTS.md --input docs --input skills`. Exercise changed commands and refusal paths. Publishing, merging, and pushing to main require explicit task authorization.

## Engineering and ownership

Start with the [engineering map](docs/internal/index.md) and [local principles](docs/internal/philosophies/engineering.philosophy.md). Preserve the standalone public package. Do not import private policy or require a private checkout. Use public Stavel guidance for capability ownership and CLI responsibilities when available. Apply the repository's explicit local rules. For proposed inheritance, review licensing, source revision, selected topics, conflicts and actual enforcement before adoption.

Inspect entry points and existing owners first. Update product intent for changed user outcomes and the relevant design for changed mechanisms. Keep shared decisions in the product design, user syntax in public guides, and procedures with the maintainer who repeats them. Align taxonomy owners and navigation when a feature boundary changes. Preserve accepted design decisions and identify proposed changes. Before implementation, establish a proportionate plan with dependencies, failure cases and evidence. Reuse sufficient plans. Check changed behavior at real entry points, independently review the result and reconcile the work record.

## Native work

Run `stavel inspect --target .` and `stavel work list --target .` before updating work. The Markdown register is on demand under `docs/internal/dev`. Select the actual owner. Use supported IDEA and TASK commands for new work in `ideas/` and `tasks/`, preserving identity on promotion. DEFECT is the intended classification for a reproducible fault. Stavel 0.4.0 has no dedicated defect capture command. Until supported, use the existing authoritative issue or task with reproduction and expected behavior. Reserve `defects/` for supported capture. Never fabricate records or duplicate a tracker.

Treat external tracker terminology as input. Do not generate a native story. Keep outcomes, acceptance, blockers and next action in the authoritative work item. Preview `stavel work update --target . --input FILE`, review the saved plan, then use `stavel work apply --target . --plan PLAN --dry-run` before applying that same plan without the flag. Preserve the original capture and history. Recheck work state and record evidence at handoff. Do not close a task on implementation alone when verification or publication remains outstanding.

The [workflow topic](.stavel-config/workflow.config.json) selects repository templates and omits the native story artifact. Use `stavel artifacts plan --target . --input FILE` to preview the selected artifact, owner, identifier and facts. Review paths and unresolved choices before any write. Stavel 0.4.0 still asks a separate question in packet planning. Set `"stories": false` explicitly in packet inputs. Configuring generation as never would still require a story template. Recheck both paths when upgrading.

After documentation or configuration changes run `stavel check --target .`, inspect the affected previews and run maintained Markdown checks.

Preview internal navigation with `node dist/mdcomposer.cli.cjs compose --root . --input docs/internal --audience internal --dry-run --json`. The public provenance record shares that tree. An unfiltered preview tries to give it links to internal indexes and is correctly refused. Inspect the proposed scope before applying any edits.

## Verification handoff

Keep reviewed composition inputs, expected outputs and compatibility fixtures.

Report checks, results and limits to the maintainer. Keep reproducible procedures and durable findings with their owners. Preserve required acceptance records, curated assets and governed evidence. Routine completion reports and raw captures stay out of Git. Use ignored runner outputs or a unique run under root `.verification/`. Clean up only resources created by that run on success. Never follow links or junctions or sweep shared storage. Identify safely retained failure diagnostics and requested evidence in the handoff.
