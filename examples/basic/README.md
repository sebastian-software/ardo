# Basic Ardo example

A small static documentation site with Markdown/MDX, built-in search, and an
interactive React counter. Use Node.js 22.22 or newer.

## Run in this repository

From the repository root:

```bash
pnpm install
pnpm build
pnpm --dir examples/basic dev
```

Build and preview this site with:

```bash
pnpm --dir examples/basic build
pnpm --dir examples/basic preview
```

The static site is written to `build/client/` inside the example.

## Copy into your own project

1. Copy this directory from the `ardo-v<version>` tag matching your selected
   Ardo release. During Ardo development, use the same checkout revision.
2. Replace `ardo: workspace:*` in `package.json` with that exact released version.
3. With pnpm, add this minimal `pnpm-workspace.yaml` before installing dependencies. In an
   existing pnpm workspace, add `esbuild` to the root build policy.

   ```yaml
   packages:
     - "."
   allowBuilds:
     esbuild: true
   ```

4. Set `siteUrl` in `ardo.config.ts` to your public origin.
5. Run `pnpm install`, `pnpm exec tsc --noEmit`, and `pnpm build`. Use `pnpm dev`
   to edit the site and `pnpm preview` to inspect its production output.

Use your project's own lockfile. The example's Ardo dependency manages React,
React DOM, and Vite; TypeScript is only a development tool. Any TypeScript 6 or
newer works. The example uses stable TypeScript 6. If you add native API
documentation, switch to the compiler version listed in the API documentation guide.

## Files to edit

- `app/routes/` contains authored Markdown, MDX, and React pages.
- `app/Counter.tsx` is a small interactive React component.
- `app/root.tsx` renders `<ArdoRoot />`: header, sidebar, and footer with their
  defaults. Pass them as children to change them. Ardo supplies the HTML shell,
  the client and server entries, the route table, the site config, and its
  stylesheet.
- Optional `ardo.config.ts` sets the title and site options. This example serves
  from the domain root; select the deployment settings for your host.
- `tsconfig.json` extends `ardo/tsconfig`, which configures TypeScript for
  Ardo's shared React runtime.

`build/` is generated. Do not edit it by hand. `ardo build` prerenders every page
to `build/client/` and checks its internal links.

## Optional features

Add [API documentation](https://ardo-docs.dev/v6/en/guide/api-documentation/),
[external content or collections](https://ardo-docs.dev/v6/en/guide/content-sources/),
or [deployment settings](https://ardo-docs.dev/v6/en/guide/deployment/) to this same
setup. The [Agent Instructions](https://ardo-docs.dev/v6/en/guide/agent-instructions/#the-basic-example)
explain how to copy this example and keep its package boundary.
