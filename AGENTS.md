# ReelVault App

Mobile client (iOS / Android / Android TV) for the ReelVault media server. Built with Expo + expo-router, talks to the server exclusively through `@reelvault/sdk`.

## Commands

```sh
bun install
bun run start        # expo dev server
bun run android      # start + android
bun run ios          # start + ios (macOS for native build)
bun run typecheck    # tsc --noEmit
bun run check:architecture  # import boundaries, route parity, thin routes
bun run lint         # biome check .
bun run lint:fix     # biome check --write .
bun run lint:ox      # oxlint --type-aware
bun test
bunx knip
npx -y react-doctor@latest . --verbose   # must report 100 / 100, no issues
```

## Architecture

- `src/common/` — code shared by every surface: SDK integration (`api/`), feature hooks and stores (`features/`), shared primitives (`ui/`), design tokens (`design/`), i18n and pure helpers (`lib/`).
- `src/platforms/phone/` — touch surface (phone and tablet): expo-router tree in `app/`, screen implementations in `screens/`, phone design system in `ui/`, touch-only logic in `features/`.
- `src/platforms/tv/` — TV surface: expo-router tree in `app/`, screen implementations in `screens/`, TV design system in `ui/`.
- The server authenticates with HttpOnly cookies, so the app replays its session as an explicit `Cookie` header on every request — including HLS segments. `SessionController` owns the cookie jar; `session-fetch` wraps the fetcher used by `ReelVaultClient`.
- Server URL and cookies are persisted via `expo-secure-store`.
- `docs/ARCHITECTURE.md` describes the dependency rules and lifecycle.

## Standards

- Lint is always 0: `biome check .` and `oxlint --type-aware` must pass, no suppressions.
- React Doctor is always 100/100 with zero errors and zero warnings: run `npx -y react-doctor@latest . --verbose` before finishing any change and fix every finding at the root cause. No suppressions, no disabling rules, no config changes to hide findings.
- Names and types carry the meaning. Comment only where the code cannot say why (a non-obvious constraint, ordering, or workaround), never to restate what a line does.
- Pure logic (cookie jar, session controller, server-url) is dependency-injected and covered by `bun test`; it must not import React Native modules.
- `@reelvault/sdk` is the only API surface. Never hand-roll endpoints outside the SDK.
- Player engine sits behind the `PlayerEngine` abstraction — the HLS engine must stay swappable (react-native-video now, native mpv module later).

## Device scope

Phone-first build. Android TV ships as an `EXPO_TV=1` build variant of this same codebase; tvOS will use react-native-tvos when it is added. Tablets run the touch build, so tablet work is responsive layout inside `platforms/phone`. Keep D-pad compatibility in mind when styling focusable UI.
