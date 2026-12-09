# Agent Guide

Purpose: rules and commands every agent task in this repository needs. Read when: always.
Last verified: 2026-12-09.

## Commands

- Install dependencies: `npm install` (or `bun install --frozen-lockfile` in CI)
- Start local dev server: `npm run dev` (launches Vite + API proxy via `scripts/dev.mjs`)
- Run all unit tests (headless Chromium): `npm run test:headless`
- Run one test file: `npx vitest run --project chromium js/tests/security-hardening.test.js`
- Run Node server security tests: `npm run test:security`
- Run all linters and architecture check: `npm run lint`
- Format repository files: `npm run format`
- Build production bundle (includes Vite TypeScript transpilation): `npm run build`

## Conventions

| Kind | Convention | Example | Exceptions |
| --- | --- | --- | --- |
| Source modules | camelCase or kebab-case | `js/themeStore.js`, `js/music-api.js` | TypeScript UI primitives in PascalCase/kebab-case (`js/ui/components/custom-select.ts`) |
| Functions & variables | camelCase | `sanitizeHttpUrl`, `playTrackFromQueue` | Legacy `Player` / `MusicAPI` PascalCase classes |
| Constants | UPPER_SNAKE_CASE | `MAX_JSON_BODY_BYTES`, `SVG_PLAY` | None |
| CSS custom properties | kebab-case | `--muted-foreground`, `--player-bar-height-desktop` | None |
| Unit tests | `*.test.{js,ts,mjs}` | `js/tests/security-hardening.test.js` | Node HTTP middleware tests in `tests/` |

- Use `js/navigation.js`, `js/notifications.js`, and `js/playerPresenter.js` instead of importing `js/router.js`, `js/ui.js`, or `js/player.js` from leaf modules (enforced by `scripts/check_architecture.mjs`).
- Keep side-effect free pure helpers in `js/security.js`, `js/mediaUpload.js`, `js/accounts/syncUtils.js`, and `js/ui/components/`.
- Prefer constructor dependency injection and falsifiable unit assertions without live network calls.

## Gotchas

- **Vitest runs inside Playwright Chromium**: Node built-in suites (`node:test`) fail inside Vitest unless excluded in `vite.config.ts` (`exclude: ['tests/**']`). Put Node middleware tests under `tests/`.
- **ESLint `@typescript-eslint/no-floating-promises` applies across `.js` and `.mjs`**: use `void` or `await` on top-level `node:test` calls like `await describe(...)` and `await it(...)`.
- **Static + dynamic imports collapse split chunks**: do not mix static imports in boot modules with `import()` for the same module path.
- **Standalone `npx tsc --noEmit` is not enabled in CI**: `tsconfig.json` specifies `ignoreDeprecations: "6.0"` alongside `.ts` specifier imports resolved by Vite during `npm run build` and Vitest.
- **No em dashes or semicolons in prose, comments, docs, or commit messages**: use full stops, colons, commas, or separate lines.

## Docs

- [README.md](README.md): project overview, screenshots, setup, scripts, env vars, HTTP endpoints, and doc index.
- [ARCHITECTURE.md](ARCHITECTURE.md): module map, dependency boundaries, and architectural decisions.
- [DATABASE.md](DATABASE.md): IndexedDB `MonochromeDB` stores, PocketBase schema, and sync invariants.
- [DESIGN.md](DESIGN.md): colour tokens, typography scale, custom UI primitives, and responsive layout rules.
- [SECURITY.md](SECURITY.md): threat model, mitigations, security tests, and historical secret rotation actions.
- [RESEARCH.md](RESEARCH.md): dated technical rationale behind stack and hardening choices.
- [CONTRIBUTING.md](CONTRIBUTING.md): contributor setup, branch flow, and commit conventions.
