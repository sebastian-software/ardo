---
name: version
description: Add a new major documentation version under its own path, keeping older majors as static folders.
---

# Add a documentation version

Ardo builds the current documentation under the path of its active version, such as `/v4/`. It also writes `versions.json`, the version switcher, and, by default, a root redirect to that version. Ardo can restore older majors from snapshots of their original builds.

## Check the existing setup

- Read `ardo.config.ts`. If `versioning.versions` already lists the new id and `versioning.current` names it, stop. The version is set up.
- If `versioning` is missing or `false`, the project has no versions yet. Plan the new version as the first one, and tell the user that its URLs move under the version path.

## Inspect the project

- Confirm `base`, which is the deployment root, and `siteUrl`, which canonical links and the sitemap need.
- Find where the previous major is deployed: its `build/client/<path>/` folder, the CI workflow, or the host's artifact. Older versions must come from their own retained build.
- Note the source revision (tag or branch) of the outgoing major. Its content can be rebuilt only from that revision.
- Choose the scope. The default versions the whole site. `directories` versions only areas such as `guide` and `api-reference`, and keeps the home page and news unversioned. With `directories`, `rootRedirect: true` is rejected.

## Confirm the plan

State the new id, label, and path, the scope, where the outgoing folder is kept, and which URLs change for readers. Ask the user to confirm before editing.

## Apply the change

1. With the outgoing version still current, run `pnpm exec ardo build` and `pnpm exec ardo version snapshot v3` (using its actual id). Commit the resulting archive and `snapshots.json` in `version-snapshots/`. Use the version's own revision and lockfile if you need to rebuild it.
2. Add the new version first in `versions`. The first entry is the latest version. Keep older entries, newest first:

   ```ts
   import { defineArdoConfig } from "ardo/config"

   export default defineArdoConfig({
     title: "My Docs",
     siteUrl: "https://docs.example.com",
     versioning: {
       current: "v4",
       versions: [
         { id: "v4", label: "4.x", path: "/v4/" },
         { id: "v3", label: "3.x", path: "/v3/" },
       ],
     },
   })
   ```

3. Build the new major from its own source, and keep `current` on the new id, because only the current version is built. If the site is also localized, give each version a `locales` list. See the `locale` recipe.

## Verify

- Run `pnpm exec ardo build --snapshots version-snapshots`. Use the same command in the deployment workflow and publish `build/client/` (or the configured client output).
- Check that `build/client/v4/index.html` exists, that `build/client/index.html` redirects to `/v4/`, and that `build/client/versions.json` lists every version.
- Check that the retained older pages and assets still load from the client output before deploying.
- If `ardo check` is available in the installed version, run it.
