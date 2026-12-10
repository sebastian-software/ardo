# Internal regression fixtures

Only `examples/basic` is a public setup reference. These fixtures preserve
feature-specific inputs without adding more starter projects.

`tests/integration/examples/project.ts` copies Basic into a temporary directory,
applies an overlay, and uses that fixture's installed dependencies. The packed
consumer suite installs Basic and the native API overlay outside the workspace.

- `native-api/`: complex TypeScript declarations and their generated Markdown/HTML.
- `multiple-api-projects/`: separate TypeScript configurations and output prefixes.
- `content-sources/`: external Markdown, collection schema, and a React data consumer.
- `github-pages/`: subpath links, assets, prerendering, and flattened static output.
- `sitemap/`: TSX route exclusions that preserve pages and sibling sitemap entries.
- `custom-shell/`: a document shell from `ArdoHead`, `ArdoOutlet`, and `ArdoScripts` only, with
  Markdown pages and a publication whose index and tag modules give the root page data; browser
  tests serve a temporary copy, and the staged-build test copies it from a Git repository.
- `image-metadata/`: a small JPEG with GPS EXIF data for the provider metadata warning.
- `client-recovery/`: English/German client module, metadata, hydration, and rendering failures,
  with default and custom roots. The fixture replaces Basic's route tree.
- `rtl/`: English and Arabic route trees on Basic's default root, for `<html dir>` and the
  mirrored chrome. The fixture replaces Basic's route tree.
- `runtime/`: a standalone internal app for shared-runtime hydration, bundled SSR,
  stylesheet ownership, and bare layouts with custom chrome.

The API fixture manifests declare optional compiler peers for workspace
installation. Other overlays reuse Basic's dependencies. Runtime is also served
directly by browser tests and therefore has its own small app shell.

Run from the repository root:

```bash
pnpm build
pnpm test:integration
pnpm test:e2e:examples
ARDO_EXAMPLE_BROWSER_SERVER=preview pnpm test:e2e:examples
pnpm test:e2e:recovery
```

Install Chromium with `pnpm exec playwright install chromium` if it is not
already available. The main `pnpm test:e2e` command remains scoped to the docs
site and version snapshots.
