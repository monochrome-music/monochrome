# Contributing

Purpose: how outside contributors propose changes. Read when: preparing a contribution.
Last verified: 2026-12-22.

## Setup

Follow the prerequisites and local installation steps in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#quick-start), then enable the local secret-scanning pre-commit hook:

```bash
git config core.hooksPath .githooks
```

See [AGENTS.md](AGENTS.md) for naming and test rules, [ARCHITECTURE.md](ARCHITECTURE.md#where-new-code-goes) for where code goes, and [DESIGN.md](DESIGN.md) before changing the interface.

## Workflow

1. **Discuss major changes early**: open a GitHub issue or reach out on Discord before starting large features or structural refactors.
2. **Branch cleanly**: create a focused branch (`feature/<name>` or `fix/<name>`) targeting `main`.
3. **Understand every submitted line**: AI tools may assist exploration and cleanup, but unvetted pull requests whose author cannot explain edge cases will be closed.
4. **Run all local checks before committing**:

```bash
npm run lint
npm run lint:clones
npm run test:security
npm run test:headless
node --test tests/frontend-interactions.test.mjs
npm run test:e2e
npm run build
npm run test:build
npm audit --omit=dev --audit-level=high
```

5. **Write clean commits**: use an imperative subject line of at most 72 characters with no trailing full stop, followed by a blank line and concise `- ` body bullets describing concrete changes from the diff (without AI attribution lines, semicolons, or em dashes in prose).
6. **Open a pull request**: explain what changed, why, how it was verified locally, and reference any related issue. For a visual change, recapture `docs/screenshots/` with `scripts/capture_screenshots.mjs`.
