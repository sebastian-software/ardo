# Upgrading from Ardo 6 to 7

## Imports

The package root now exports types only. Split mixed imports by where the values run.

```tsx
import type { ArdoConfig, ArdoPageData, ArdoSidebarItem } from "ardo"
import { defineArdoConfig } from "ardo/config"
import { ArdoLink, useArdoActivePath, useArdoContext } from "ardo/runtime"
import { ArdoImage, ArdoLayout } from "ardo/ui"
import hero from "./hero.jpg"
```

Keep using `<ArdoImage src={hero} />` with an ordinary default image import. Import the component from `ardo/ui` so the Vite transform recognizes it.

Rename `useIsActivePath` to `useArdoActivePath`. Replace reads of the raw `ArdoContext` with `useArdoContext()` inside a provider. The context object is private. Plain functions such as `navigateTo` and `registerIcons` keep their names.

Move publication and image type imports from `ardo/ui` to `ardo/config` or the root. Content types now start with `Ardo` in both `ardo` and `ardo/config`. For example, `PageFrontmatter` becomes `ArdoPageFrontmatter`, `TOCItem` becomes `ArdoTOCItem`, and `PublicationPostProps` becomes `ArdoPublicationPostProps`. The same rule applies to post, author, publication, image, sidebar item and social link types. Configuration types such as `PublicationConfig` keep their names. To use the component and the type together, write `import type { ArdoPost as Post } from "ardo"` and `import { ArdoPost } from "ardo/ui"`.

Remove calls to `resolveConfig`. The plugin resolves project defaults and the Vite base during startup. Use `defineArdoConfig` to author options and `useArdoConfig()` from `ardo/runtime` to read configuration in components.

## Navigation, cards and page metadata

Use `to` for internal paths and `href` for external URLs. Replace `link` in hero actions, feature cards, sidebar items and pagination overrides. Sponsor and social links use `href`. Change internal card destinations from `href` to `to`, including MDX cards. Update custom sidebar transforms and pager code that reads `item.link` to use `item.to` or `item.href`.

```tsx
<ArdoNavLink to="/api" activeMatch="/api">API</ArdoNavLink>
<ArdoSidebarSection id="api" label="API" to="/api" match="/api" />
<ArdoHero actions={[{ text: "Guide", to: "/guide" }, { text: "Source", href: "https://github.com/example/project" }]} />
```

Both match props treat strings as literal prefixes ending at a path boundary. A trailing slash is optional. The prefix `/api` includes `/api/v1` and excludes `/api-reference` and `/x/api`. Replace strings like `"^/guide/"` with `"/guide"`, or pass a real regular expression or a pathname predicate for custom matching.

`lastUpdated={{ text: "Updated" }}` now shows the date when available. Omit the option or set `enabled: false` to hide it. Page frontmatter can still opt out with `lastUpdated: false`.
