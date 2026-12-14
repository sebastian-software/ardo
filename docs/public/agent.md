# Set up Ardo with a coding agent

1. Determine the task and version. For a new site, check `npm view ardo version` and use the stable release unless a different version was requested. For an existing site, read its manifest and lockfile, then keep the installed major unless the task is an upgrade.
2. Follow the [Ardo 6 Agent Instructions](https://ardo-docs.dev/v6/en/guide/agent-instructions.md) for a new site, adoption, or an upgrade to Ardo 6. For a new site, they point to the Basic example at the matching release tag. For an upgrade from Ardo 5, also read the [upgrade guide](https://ardo-docs.dev/v6/en/guide/releases/upgrade-to-v6.md).
3. Run the project's Ardo checks, typecheck, and build. Check the prerendered pages and report the selected version, changes, and results.

For older versions, start with the guides for [Ardo 5](https://ardo-docs.dev/v5/), [Ardo 4](https://ardo-docs.dev/v4/), or [Ardo 3](https://ardo-docs.dev/v3/). To set up Ardo 6 by hand, follow [Getting Started](https://ardo-docs.dev/v6/en/guide/getting-started/#manual-installation).
