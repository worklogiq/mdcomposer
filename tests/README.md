# Testing the distributed product

<!-- mdcomposer:meta
title: "Testing the distributed product"
kind: "overview"
state: "draft"
audience: "internal"
owner: "repository-maintainer"
updated: "2026-12-19"
-->

The [test runner](../scripts/test.tool.js) discovers direct children ending in `.test.cjs`. Use composition.test.cjs for input, output and refusal cases. Use distribution.test.cjs for installation, CLI behavior and relocated skill checks. Both exercise built entry points. Keep fixtures local, use owned temporary roots and clean them after each test.

Add a case that fails under the old behavior, then run `npm test` from the root. Check that the case actually ran. For a release boundary change, follow the [delivery plan](../docs/internal/dev/platform-composition.execution-plan.md) and inspect the packed files. Keep project-specific behavior outside the [generic contract](../skills/mdcomposer/references/composition.guide.md).
