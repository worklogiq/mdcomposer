# Publish links for a destination

<!-- mdcomposer:meta
title: Publish links for a destination
audience: public
-->

Leave the verified bundle unchanged for offline readers. Create a separate directory for each publisher. The publisher serves pages and attachments at the URLs recorded in `routes.json`. The output contains Markdown and assets at their original paths. It has no HTML renderer or release manifest.

## Static site

For a verified bundle in `release`, save `{"kind":"static","base":"/docs/v1/"}` in `site.json` next to that directory.

```sh
mdcomposer transform --root . --input release --config site.json --out website --dry-run --json
mdcomposer transform --root . --input release --config site.json --out website
```

Read the preview's `rewrites` for source locations and proposed URLs. Plain Markdown pages get directory URLs. For example, `guides/setup.md#requirements` becomes `/docs/v1/guides/setup/#requirements`. A directory's `index.md` uses its parent URL. Assets retain extensions. Relative links resolve from the composed article, including imported passages. Query strings and fragments survive. A renderer must assign the bundle heading slugs and serve routes under the same base. Open a nested page directly and check that its rendered link reaches the intended heading and its image URL returns the included bytes.

## Page and attachment IDs

Use an explicit mapping for a publisher that assigns identities. For a bundle containing only the three files below plus the manifest, save this as `ids.json` and rerun the command with `--config ids.json --out wiki`.

```json
{
  "kind": "map",
  "routes": {"index.md": "/pages/1", "setup.md": "/pages/2", "logo.png": "/attachments/3"},
  "anchors": {"setup.md#requirements": "section-42"}
}
```

Map every article, directory index, attachment and variant to a unique root-relative path or HTTPS URL. Use encoded paths without queries or fragments. Optional anchor overrides use decoded source slugs and target IDs. A missing route, excluded file, ambiguous URL or unknown heading stops the operation. Correct the mapping and preview again. Use a fresh directory for changed results.

```ts
import { transformBundle, type DestinationConfig } from '@worklogiq/mdcomposer';
const config: DestinationConfig = { kind: 'static', base: '/docs/v1/' };
const preview = transformBundle({root: '.', inputDir: 'release', outputDir: 'website', config, dryRun: true});
console.log(preview.rewrites);
```

A host can construct the typed map from its routing table. For GitHub repository views, map Markdown to pinned blob URLs and images to approved raw URLs. Pages can use the static layout when its route rules match. Azure DevOps Wiki may need page paths and anchor overrides. For Confluence, create pages and upload attachments in the publisher first, then supply the assigned URLs. These are integration approaches. Live provider behavior, redirects, remote page creation and authentication are outside this command. No repository code runs.
