# Set up Ardo with a coding agent

1. Determine the task and version. For a new site, check `npm view ardo version` and use the stable release unless a different version was requested. For an existing site, read its manifest and lockfile, then keep the installed major unless the task is an upgrade.
2. Follow the [Ardo 7 Agent Instructions](https://ardo-docs.dev/v7/en/guide/agent-instructions.md) for version 7. When upgrading from Ardo 6, read the [migration guide](https://github.com/sebastian-software/ardo/blob/main/packages/ardo/MIGRATION.md). For version 6, use the [Ardo 6 Agent Instructions](https://ardo-docs.dev/v6/en/guide/agent-instructions.md).
3. Run the project's Ardo checks, typecheck, and build. Check the prerendered pages and report the selected version, changes, and results.

For older versions, start with the guides for [Ardo 5](https://ardo-docs.dev/v5/), [Ardo 4](https://ardo-docs.dev/v4/), or [Ardo 3](https://ardo-docs.dev/v3/). To set up Ardo 7 by hand, follow [Getting Started](https://ardo-docs.dev/v7/en/guide/getting-started/#manual-installation).
