# Engineering documentation

<!-- mdcomposer:meta
title: Engineering documentation
kind: overview
state: draft
audience: internal
owner: mdcomposer
updated: 2026-12-25
-->

Start with [product intent](product/mdcomposer.product.md) for user journeys and the [architecture](product/mdcomposer.design.md) for common interfaces, trust and compatibility. The [public documentation](../public/index.md) owns user instructions.

## Product ownership

| Capability | Focused feature | Contract |
| --- | --- | --- |
| [Composition and validation](product/capabilities/composition/composition.design.md) | [Pinned acquisition](product/features/acquisition/acquisition.design.md) | [Composition](../public/composition.guide.md) and [sources](../public/sources.guide.md) |
| [Portable distribution](product/capabilities/distribution/distribution.design.md) | [Destination mapping](product/features/destinations/destinations.design.md) | [Bundles](../public/bundles.guide.md) and [transformations](../public/destinations.guide.md) |

The taxonomy places capabilities and features under the product. The table connects each focused feature to its capability. Keep closely coupled behaviors such as excerpt selection and navigation in the capability design. Create another feature home only when a distinct contract or lifecycle warrants it.

## Maintainer workflow

Apply the [engineering principles](philosophies/engineering.philosophy.md) and [contributor instructions](../../AGENTS.md). Use the [product template](templates/design/product.template.md) for changed outcomes, the [design template](templates/design/design.template.md) for decisions and the [execution plan template](templates/execution/execution-plan.template.md) for sequencing. Record actual review separately from draft status. Extend the nearest existing owner before creating a document.

The [release guide](dev/release.guide.md) owns the repeatable procedure. The [release TASK](dev/tasks/task-qualify-mdcomposer-for-a-public-npm-release-2096e9ac6bfa.recon.md) owns acceptance and progress. Use Stavel work discovery for the current register.

## Historical evidence

[Extraction provenance](dev/mdcomposer-provenance.overview.md), the [platform plan](dev/platform-composition.execution-plan.md), the [portable plan](dev/portable-documentation.execution-plan.md) and the [retrospective](dev/portable-documentation-architecture.overview.md) retain origins, implementation sequence, measurements and defect reproductions. Follow current design and guides for new work.
