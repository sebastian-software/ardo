# ADR 0006: Ardo Prefix for Components, Hooks and Content Types

## Status

Accepted

## Context

Public components had inconsistent names. Some were generic (`Header`, `Footer`, `Sidebar`, `Tip`), which could cause namespace collisions with user components. The export path `ardo/theme` was also misleading since it contained UI components, not just theme definitions.

## Decision

Public components and content types use the `Ardo` prefix. Hooks start with `useArdo`. Plain functions such as `navigateTo` and `registerIcons` and configuration options such as `MarkdownConfig` keep their names. Use `useArdoContext` to read context. The context object stays private.

The root `ardo` entry exports types only. Import components from `ardo/ui` and runtime hooks and providers from `ardo/runtime`.

## Consequences

### Naming convention

| Before                     | After                      |
| -------------------------- | -------------------------- |
| `Header`                   | `ArdoHeader`               |
| `Footer`                   | `ArdoFooter`               |
| `Sidebar`                  | `ArdoSidebar`              |
| `Tip`, `Warning`           | `ArdoTip`, `ArdoWarning`   |
| `CodeBlock`                | `ArdoCodeBlock`            |
| `Hero`, `Features`         | `ArdoHero`, `ArdoFeatures` |
| `import from "ardo/theme"` | `import from "ardo/ui"`    |

### Benefits

- Consistent, predictable naming convention
- No namespace collisions with user components
- Export path `ardo/ui` accurately reflects the contents
- Immediately recognizable which components come from Ardo

### Breaking changes

- All imports must be renamed
- Export path changes from `ardo/theme` to `ardo/ui`
