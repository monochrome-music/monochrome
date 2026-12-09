# Contributing

Purpose: how outside contributors propose changes. Read when: preparing a contribution.
Last verified: 2026-12-09.

## Setup

Follow the prerequisites and local installation steps in [README.md](README.md#quick-start), then enable the local secret-scanning pre-commit hook:

```bash
git config core.hooksPath .githooks
```

See [AGENTS.md](AGENTS.md) for codebase naming conventions, dependency rules (`scripts/check_architecture.mjs`), and browser test boundaries.

## Workflow

1. **Discuss major changes early**: open a GitHub issue or reach out on Discord before starting large features or structural refactors.
2. **Branch cleanly**: create a focused branch (`feature/<name>` or `fix/<name>`) targeting `main`.
3. **Follow module boundaries**: keep UI primitives inside `js/ui/components/`, pure helpers inside `js/security.js` / `js/utils.js`, styles inside `styles/` in base-before-modifier order, and crawler edge handlers wired to `functions/_shared/`.
4. **Understand every submitted line**: AI tools may assist exploration and cleanup, but unvetted pull requests whose author cannot explain edge cases will be closed.
5. **Run all local checks before committing**:

```bash
npm run lint
npm run test:security
npm run test:headless
npm run build
npm audit --omit=dev --audit-level=high
```

6. **Write clean commits**: use an imperative subject line of at most 72 characters with no trailing full stop, followed by a blank line and concise `- ` body bullets describing concrete changes from the diff (without AI attribution lines, semicolons, or em dashes in prose).
7. **Open a pull request**: explain what changed, why, how it was verified locally, and reference any related issue.
