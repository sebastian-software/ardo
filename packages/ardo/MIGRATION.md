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
