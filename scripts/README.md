# Maintainer commands

<!-- mdcomposer:meta
title: "Maintainer commands"
kind: "overview"
state: "draft"
audience: "internal"
owner: "repository-maintainer"
updated: "2026-12-19"
-->

From a fresh checkout with a supported Node version, run `npm ci` then `npm run check`. This runs type checking, the [build](build.tool.js) and the [test runner](test.tool.js). Use `node dist/mdcomposer.cli.cjs --help` to confirm that a rebuilt command is available. If an entry is missing, check the build inputs and the package exports before editing the [source](../src/README.md).

Only local build and verification tasks belong here. Test cases live in [tests](../tests/README.md). Public commands require [contract coverage](../skills/mdcomposer/references/composition.guide.md) and a packaged consumer check. Run `npm pack --dry-run` to review the delivered files.
