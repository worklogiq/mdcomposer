# mdcomposer changelog

<!-- mdcomposer:meta
title: mdcomposer changelog
audience: public
owner: WorkLogiq
-->

## 0.2.0 candidate

Proposed initial public release. Registry publication and verification are pending.

### Compose and distribute

- Preview changes through the CLI or TypeScript API. Reuse files, heading sections and named excerpts. Refresh directory indexes, Home/Up links and selected page outlines.
- Acquire approved repository files explicitly, then compose offline from verified pins. Build portable public documentation with assets, variants, navigation and context links.
- Verify the inventory before transforming Markdown links for static routes or mapped destinations. Use the standalone skill or install the package with Node.js 20.19 or later. Both ESM and CommonJS entry points include declarations.

### Compatibility and limits

Existing directives, plan format 1 and portable schema 1 remain supported. Keep previously vendored prereleases pinned until separately tested. Preview existing projects before applying changes. Unsafe import boundaries, empty destinations, invalid image targets and excessive cumulative expansion now fail validation. Diagnostics trace imported text back to its source. Standalone controls preserve lookalike comments and adjoining prose. Metadata initialization skips generated headings. Public links and imports reject ambiguous metadata. Relocation preserves encoded filenames and Markdown-sensitive query text. The CLI rejects malformed or inapplicable options and checks saved plan paths against Markdown destinations before writing.

Document IDs follow paths. Duplicate heading order affects links. Render the [selected outline](bundles.guide.md#present-the-selected-outline-once) once. Readers choose responsive variants and enforce their own content and access policies. A verified digest cannot authenticate the publisher. External resources may still require a network connection.
