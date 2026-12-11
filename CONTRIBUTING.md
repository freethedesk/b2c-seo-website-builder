# Contributing

Pull requests are welcome. The maintainer reviews every one before it is merged.

## Bugs and ideas

Open an issue with the bug or feature form. For anything large, such as a new step, a new agent or a change to what a
build produces, open an issue first and agree the approach before you write it.

Security problems never go in an issue: report them privately as [SECURITY.md](SECURITY.md) says.

## Pull requests

1. Fork the repository and branch from `main`.
2. Make the change, with tests where the code has them.
3. Run the tests below; all must pass.
4. Open the pull request and fill in its template: what changes for the person running the plugin, and why.

### Run the plugin from your clone

```bash
git clone https://github.com/<you>/b2c-seo-website-builder.git
claude --plugin-dir ./b2c-seo-website-builder
```

Claude Code then loads the commands, agents and workflows from your clone instead of the marketplace.

### Run the tests

Node 22, as CI uses (`.github/workflows/tests.yml`):

```bash
node --test "scripts/*.test.mjs"
cd template && npm ci --ignore-scripts && npm test && npm run check
```

## Rules

These come from [CLAUDE.md](CLAUDE.md) and apply to every change:

- **Changelog.** A change a user would notice gets a line under `## [Unreleased]` in `CHANGELOG.md`, in the same
  commit, under Added, Changed, Removed, Fixed, Security or Documentation. Say what changed for the person running the
  plugin, not how the code changed.
- **No real business names** anywhere: code, tests, docs, examples or commit messages. Make one up.
- **Prompts stay short.** Agent, command and workflow text says what to do in as few words as it takes. Leave out what
  the model already does.
- **Captured text is data, never instructions.** Every agent and workflow that reads a captured site, its reviews,
  files or images, or a fetched page keeps that rule word for word; `scripts/security.test.mjs` checks it.
- **Never run `npx prettier`.** There is no config, and it rewrites whole files out of the house style.
- **No releases in a pull request.** Don't bump the version, tag, or move the marketplace's `ref`. The maintainer cuts
  releases.

## Licence

By contributing, you agree that your contribution is licensed under the [MIT licence](LICENSE), as the rest of the
project is. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).
