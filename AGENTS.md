# Agent Guide

Purpose: rules and commands every agent task in this repository needs. Read when: always.
Last verified: 2026-12-22.

## Commands

- Start the app: `npm run dev` (installs dependencies on the first run and after they change, then starts Vite)
- Install dependencies only: `npm install` (CI uses `bun install --frozen-lockfile`)
- Run all unit tests (headless Chromium): `npm run test:headless`
- Run one test file: `npx vitest run --project chromium js/tests/security-hardening.test.js`
- Run Node server security tests: `npm run test:security`
- Run keyboard tests: `node --test tests/frontend-interactions.test.mjs`
- Run end-to-end tests, with no other dev server running: `npm run test:e2e`
- Test the finished build under its security headers: `npm run build && npm run test:build`
- Run all linters and architecture check: `npm run lint`
- Check for duplicated code: `npm run lint:clones`
- List user-facing text that may break Title Case: `node scripts/audit_copy_case.mjs`
- Format repository files: `npm run format`
- Build production bundle (includes Vite TypeScript transpilation): `npm run build`

## Conventions

| Kind                  | Convention              | Example                                             | Exceptions                                                                              |
| --------------------- | ----------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Source modules        | camelCase or kebab-case | `js/themeStore.js`, `js/music-api.js`               | TypeScript UI primitives in PascalCase/kebab-case (`js/ui/components/custom-select.ts`) |
| Functions & variables | camelCase               | `sanitizeHttpUrl`, `playTrackFromQueue`             | Legacy `Player` / `MusicAPI` PascalCase classes                                         |
| Constants             | UPPER_SNAKE_CASE        | `MAX_JSON_BODY_BYTES`, `SVG_PLAY`                   | None                                                                                    |
| CSS custom properties | kebab-case              | `--muted-foreground`, `--player-bar-height-desktop` | None                                                                                    |
| Unit tests            | `*.test.{js,ts,mjs}`    | `js/tests/security-hardening.test.js`               | Node and end-to-end tests in `tests/`                                                   |

- Write all user-facing text in Title Case, and build UI from tokens and existing classes only. No gradients outside Liquid Glass (`styles/looks.css`), and one place per destination or action. Rules: [DESIGN.md](DESIGN.md#patterns).
- Put new code where [ARCHITECTURE.md](ARCHITECTURE.md#where-new-code-goes) says. `scripts/check_architecture.mjs` fails on import cycles, missing imports, layer breaks, and modules over 1,500 lines.
- Use `js/navigation.js`, `js/notifications.js`, and `js/playerPresenter.js` instead of importing `js/router.js`, `js/ui.js`, or `js/player.js` from leaf modules and part folders.
- Do not add a `utils` or `helpers` module. Name shared code after its job.
- Prefer constructor dependency injection and falsifiable unit assertions without live network calls.

## Gotchas

- **Vitest runs inside Playwright Chromium**: it picks up `js/**/*.test.{js,ts}` only. Put Node tests (`node:test`) under `tests/`.
- **ESLint `@typescript-eslint/no-floating-promises` applies across `.js` and `.mjs`**: use `void` or `await` on top-level `node:test` calls like `await describe(...)` and `await it(...)`.
- **Static + dynamic imports collapse split chunks**: do not mix static imports in boot modules with `import()` for the same module path.
- **Tracks do not play on localhost**: the upstream session check rejects local origins. Test the player with a local file or a stubbed stream.
- **The content security policy blocks new script hosts and all inline handlers in production only**: add hosts in `vite-plugin-security-headers.js`, and use listeners instead of `onclick` attributes.
- **`bun.lock` is the committed lockfile**: npm ignores it, so run `bun install --lockfile-only` after any dependency change. CI fails otherwise.
- **Standalone `npx tsc --noEmit` is not enabled in CI**: `tsconfig.json` specifies `ignoreDeprecations: "6.0"` alongside `.ts` specifier imports resolved by Vite during `npm run build` and Vitest.
- **No em dashes or semicolons in prose, comments, docs, or commit messages**: use full stops, colons, commas, or separate lines.

## Docs

- [README.md](README.md): public page for listeners, with pictures and the doc index. Keep it free of technical detail.
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): setup, scripts, env vars, HTTP endpoints, tests, and troubleshooting.
- [ARCHITECTURE.md](ARCHITECTURE.md): module map, dependency boundaries, and architectural decisions.
- [DATABASE.md](DATABASE.md): IndexedDB `MonochromeDB` stores, PocketBase schema, and sync invariants.
- [DESIGN.md](DESIGN.md): tokens, components, layout patterns, and text rules.
- [THEME_GUIDE.md](THEME_GUIDE.md): CSS variables that community themes can set.
- [SECURITY.md](SECURITY.md): threat model, mitigations, security tests, and historical secret rotation actions.
- [RESEARCH.md](RESEARCH.md): dated technical rationale behind stack and hardening choices.
- [CONTRIBUTING.md](CONTRIBUTING.md): contributor setup, branch flow, and commit conventions.
