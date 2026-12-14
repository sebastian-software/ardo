---
name: locale
description: Add a language as a complete static route tree, with a locale switcher and translated interface labels.
---

# Add a locale

Ardo builds each configured locale as a static route tree under `app/routes/<locale>/`. By default, the build fails and names each missing translation. With `fallback: "defaultLocale"`, missing translations render the original page with a notice.

## Check the existing setup

- Read `ardo.config.ts`. If `i18n.locales` already lists the new id and `app/routes/<id>/` contains every route, stop. The locale is set up.
- If `i18n` is `false` or missing, this is the first localized build. Plan the default locale too.

## Inspect the project

- List the route files under `app/routes/`. Place routes in locale directories and keep their slugs consistent across languages.
- Choose whether to keep existing default-language URLs with `prefixDefaultLocale: false`. If you want prefixed URLs, set `redirectUnlocalized: true` to redirect the old paths.
- Read `app/root.tsx` for `<ArdoRoot>` and any `labels`. Interface labels default to English.
- If `versioning` is set, each version's `locales` list decides which locales it serves. See the `version` recipe.
- Set `siteUrl` if canonical and alternate-language links are needed.

## Confirm the plan

State the new locale id and label, the default locale, the routes and interface labels to translate, and whether to enable fallback or keep the existing URLs. Ask whether the user supplies the translations or the agent drafts them. Ask for confirmation before editing.

## Apply the change

1. Add the locale in `ardo.config.ts`:

   ```ts
   import { defineArdoConfig } from "ardo/config"

   export default defineArdoConfig({
     title: "My Docs",
     i18n: {
       defaultLocale: "en",
       locales: [
         { id: "en", label: "English" },
         { id: "de", label: "Deutsch" },
       ],
     },
   })
   ```

2. Move the existing routes into `app/routes/<defaultLocale>/`. Copy the routes you are translating into `app/routes/<locale>/` with the same slugs. Translate the prose, frontmatter `title`, and `description`. Enable `fallback: "defaultLocale"` if translations will ship in stages. Keep code, imports, identifiers, and component names unchanged.
3. Translate the interface labels. In `app/root.tsx`, pass the labels for the active locale to `<ArdoRoot labels={...}>`. Type them as `ArdoLabelsInput` from `ardo/ui`. Every key is optional, and untranslated keys stay English. Select the set with `useArdoLocale()` from `ardo/runtime`.
4. In custom components, use `useArdoLocale()` wherever text depends on the locale.

## Verify

- Run `pnpm build` and `ardo check`. Review missing translations and fix any build errors.
- Check that each locale root has the expected URL and `lang`, and that any fallback page shows its notice and links to the original through its canonical and alternate-language metadata.
