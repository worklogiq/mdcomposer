# Finding a composition change

<!-- mdcomposer:meta
title: "Finding a composition change"
kind: "overview"
state: "draft"
audience: "internal"
owner: "repository-maintainer"
updated: "2026-12-19"
-->

Read the [contract](../skills/mdcomposer/references/composition.guide.md) and [public exports](index.ts). Start at mdcomposer.cli.ts for arguments, composer.service.ts for planning and composition, markdown.parser.ts for syntax and filesystem.util.ts for path handling. The public types live in composer.types.ts.

Add semantics to the owning service and keep CLI presentation separate. Test the public result with a [consumer fixture](../tests/README.md). Exercise malformed input and dry runs. Check refusal before writes when input hashes change. Keep local automation in [scripts](../scripts/README.md) and avoid introducing consumer-specific directory assumptions.
