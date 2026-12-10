# ReelVault App

Mobile client (iOS / Android / Android TV) for the ReelVault media server. Built with Expo + expo-router, talks to the server exclusively through `@reelvault/sdk`.

## Commands

```sh
bun install
bun run start        # expo dev server
bun run android      # start + android
bun run ios          # start + ios (macOS for native build)
bun run typecheck    # tsc --noEmit
bun run lint         # biome check .
bun run lint:fix     # biome check --write .
bun run lint:ox      # oxlint --type-aware
bun test
bunx knip
npx -y react-doctor@latest . --verbose   # must report 100 / 100, no issues
```

## Architecture

- `src/app/` — expo-router routes (file-based). User-facing scope only: onboarding, auth, browsing, player, user settings. The admin panel lives in the web client.
- `src/client/` — SDK integration. The server authenticates with HttpOnly cookies, so the app replays its session as an explicit `Cookie` header on every request — including HLS segments. `SessionController` owns the cookie jar; `session-fetch` wraps the fetcher used by `ReelVaultClient`.
- `src/features/` — feature modules (session store, auth flows, realtime).
- Server URL and cookies are persisted via `expo-secure-store`.

## Standards

- Lint is always 0: `biome check .` and `oxlint --type-aware` must pass, no suppressions.
- React Doctor is always 100/100 with zero errors and zero warnings: run `npx -y react-doctor@latest . --verbose` before finishing any change and fix every finding at the root cause. No suppressions, no disabling rules, no config changes to hide findings.
- Names and types carry the meaning. Comment only where the code cannot say why (a non-obvious constraint, ordering, or workaround), never to restate what a line does.
- Pure logic (cookie jar, session controller, server-url) is dependency-injected and covered by `bun test`; it must not import React Native modules.
- `@reelvault/sdk` is the only API surface. Never hand-roll endpoints outside the SDK.
- Player engine sits behind the `PlayerEngine` abstraction — the HLS engine must stay swappable (react-native-video now, native mpv module later).

## Device scope

Phone-first build. Android TV / tvOS arrive as an `EXPO_TV` build variant of this same codebase (react-native-tvos) once the phone experience is stable; keep D-pad compatibility in mind when styling focusable UI.
