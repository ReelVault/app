# ReelVault App

Mobile client (iOS / Android / Android TV) for the ReelVault media server. Expo +
expo-router; talks to the server exclusively through `@reelvault/sdk`.

Load the `karpathy-guidelines` skill before starting; if it is not installed, ask
the operator for it. Do not hardcode a local filesystem path in this repository.

## Commands (run from this repo root)

```sh
bun install
bun run start                 # expo dev server
bun run android               # start + android
bun run ios                   # start + ios (macOS for native build)
bun run typecheck             # bun check (~0.2s, whole project)
bun run check:architecture    # import boundaries, route parity, thin routes (~0.1s)
bun run lint                  # bun lint                 (read-only)
bun run lint:fix              # bun lint --fix + bun fmt (writes — scope it, see below)
bun run test                  # full suite via memory guard; accepts a file: bun run test tests/<file>.test.ts
bunx knip                     # dead code (no script)
bunx react-doctor@latest --scope changed --blocking warning   # changed React files only
```

## Verification — proportional to the diff

Classify **your** changes (`git status --porcelain`); unrelated WIP is not yours.

| Tier        | Diff                                                                                                                                                    | Run                                                                                                                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 Docs only | `*.md`, TODO, CHANGELOG, comments                                                                                                                       | Nothing. No test, lint, typecheck, knip or react-doctor. Verify any link/path/command name you touched exists.                                                                                                                        |
| 1 Isolated  | one module in `src/common/lib` or `features`, or its test                                                                                               | `bun run test <tests/<file>.test.ts>` for the affected test(s) + `bun fmt <changed>` + `bun lint --no-script <changed>`                                                                                                               |
| 2 Behavior  | a feature/hook/screen/store change in one area                                                                                                          | Tier 1 + `bun run typecheck` + `bun run check:architecture` (cheap; any import/route move) + affected tests for the touched area (`rg` the module name under `tests/`). React Doctor (below) if the diff has components/hooks.        |
| 3 Shared    | `src/common/api` (session/SDK), `design/`, `ui/` primitives, both platforms, `app.config.ts`, deps/lockfile, tsconfig/biome/knip config, native modules | Full gate: `bun run lint` + `bun run typecheck` + `bun run check:architecture` + `bun run test` + `bunx knip`; react-doctor full-repo (below) only if React files changed. A `common` behavior fix is verified against both surfaces. |

Rules:

- During development run the narrowest check that can fail; widen once at the end.
  An edit invalidates earlier results for its scope only.
- Format/lint-fix is always scoped: `bun fmt <files>`. Never
  whole-repo `--write` on a dirty tree (it rewrites other people's WIP).
- `bun run test <file>` and plain `bun test <file>` coincide for a single file;
  for a suite only the script form isolates files (plain `bun test` shares one
  module registry and `globalThis` across files). A green single file proves
  that file, not the whole suite — say which you ran.
- Pre-existing or unrelated failures: show that your scoped checks pass and the
  failure names files outside your diff. Report it; do not fix it drive-by.
- Report tier + commands actually run + outcome. "Tier 0, nothing run by design"
  is complete. Never run `bun run test` (full), knip or react-doctor for a docs
  or TODO edit.

### React Doctor — scoped by default

React Doctor checks React code. Run it **only when the diff contains `.tsx`
components or hooks** (`features/`, `screens/`, `ui/`, `.hook.ts` files), and
scope it to the change:

```sh
bunx react-doctor@latest --scope changed --blocking warning              # vs HEAD
bunx react-doctor@latest --scope changed --blocking warning --include-untracked  # new files not yet committed
bunx react-doctor@latest <changed .tsx/.hook.ts files> --verbose       # explicit files
```

- Changed React code must introduce **no new findings** (exit 0 under
  `--blocking warning`). Fix at the root cause; no suppressions, no rule
  disabling, no config edits to hide findings.
- Full-repo `bunx react-doctor@latest . --verbose` (must be 100/100) is a Tier 3
  / release gate, not an every-task gate. Pre-existing findings in untouched
  files are reported, not chased.
- lefthook already runs react-doctor on staged `.tsx` at commit; do not also run
  the full scan to duplicate it.

## Architecture

- `src/common/` — shared by every surface: SDK integration (`api/`), feature hooks
  and stores (`features/`), shared primitives (`ui/`), design tokens (`design/`),
  i18n and pure helpers (`lib/`). Never imports a platform or router tree.
- `src/platforms/phone/` — touch surface: router tree in `app/`, screens in
  `screens/`, phone design system in `ui/`, touch-only logic in `features/`.
- `src/platforms/tv/` — TV surface: router tree in `app/`, screens in `screens/`,
  TV design system in `ui/`. Phone and TV never import each other.
- Route files are entry points (guard/options + screen import). Route parity
  between surfaces is enforced by `check:architecture`; a feature added to one
  surface lands on the other or is marked surface-only. See `docs/ARCHITECTURE.md`
  (dependency rules, placement table, rule-of-two lifecycle) — read the section
  matching your change, not the whole tree.
- The server authenticates with HttpOnly cookies, so the app replays its session
  as an explicit `Cookie` header on every request — including HLS segments.
  `SessionController` owns the cookie jar; `session-fetch` wraps the fetcher used
  by `ReelVaultClient`. Server URL and cookies persist via `expo-secure-store`.

## Standards

- Lint is always 0 on the files you touch: `bun lint`, no
  suppressions (`biome-ignore`, `oxlint-disable`, `@ts-ignore`/`@ts-expect-error`/
  `@ts-nocheck`), no config weakening, no `--no-verify`. If a rule seems wrong, stop and ask.
- Names and types carry the meaning. Comment only where code cannot say why
  (a non-obvious constraint, ordering, workaround), never to restate what a line does.
- Pure logic (cookie jar, session controller, server-url) is dependency-injected
  and covered by `bun test`; it must not import React Native modules. Tests live
  in `tests/`, named after the module they cover.
- `@reelvault/sdk` is the only API surface. Never hand-roll endpoints outside the SDK.
- Player sits behind the `VideoEngine` component / `EngineVideoRef` seam
  (`video-engine-types.ts`) — the HLS engine must stay swappable (expo-video
  now, native mpv module later).
- New code used by one surface only lives in that platform (rule of two): it moves
  to `common/` only when a second surface actually uses it. Unused code is deleted
  (knip), not kept "just in case".

## Device scope

Phone-first build. Android TV ships as an `EXPO_TV=1` variant of this same
codebase; tvOS will use react-native-tvos when added. Tablets run the touch
build — tablet work is responsive layout inside `platforms/phone`. Keep D-pad
compatibility in mind when styling focusable UI.

## Changelog

- **Never log a fix or optimization for functionality added in the same
  unreleased version.** A `### Fixes`/`### Performance` entry describes only
  behavior that shipped in the last release tag; if the code it fixes first
  appeared in the current unreleased version, fold the change into that feature's
  entry (or drop it). Check against git before writing an entry:
  `git tag --list 'v*' --sort=-v:refname | head -1`, then
  `git grep -l '<identifier>' <last-tag>`.
- Write for a reader who does not know the codebase: one outcome per entry, 1-2
  short sentences, result first. No implementation history, root causes,
  benchmark-harness details or intermediate measurements; a performance entry
  keeps only its headline Before → After numbers.
