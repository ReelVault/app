# Architecture

One Expo app, two surfaces: touch (phone and tablet) and TV. Both are built from the same
codebase; `EXPO_TV=1` selects the TV bundle and its router root.

```
src/
├── common/                  # used by two or more surfaces
│   ├── api/                 # @reelvault/sdk integration, session, query client
│   ├── features/            # shared hooks, stores and domain logic
│   ├── ui/                  # primitives used by both surfaces (AppRoot, BrandLogo, offline-notice hooks)
│   ├── design/              # docs only; tokens live per surface (platforms/*/ui/tokens.ts), colors in lib/theme
│   ├── i18n/
│   └── lib/                 # pure helpers (server-url, srt, format, theme selector)
└── platforms/
    ├── phone/               # touch surface
    │   ├── app/             # expo-router root
    │   ├── screens/         # screen implementations
    │   ├── ui/              # phone design system and phone-only components
    │   └── features/        # touch-only logic (push, camera, remote, background tasks)
    └── tv/
        ├── app/             # expo-router root
        ├── screens/         # TV screen implementations
        └── ui/              # TV design system
```

`app.config.ts` switches the router root:

```ts
router: {
	root: isTv ? "src/platforms/tv/app" : "src/platforms/phone/app";
}
```

## Network requests and native media

Every SDK API call goes through `src/common/api/session-fetch.ts`, which re-checks the URL
policy before each attempt: cleartext HTTP is refused for public hosts and allowed (with a
visible warning) only for private/local LAN hosts from the shared `local-network.ts` predicate.
The saved server URL is normalized to that same policy, and a stored public-HTTP server is
marked unreachable instead of sending requests.

LAN discovery probes the server's fixed default UDP port 7878; a server with a custom
`discovery.port` is reached through the connection screen's manual URL field. Startup
validation (`src/common/api/runtime.ts`) uses an 8-second per-attempt timeout instead of the
standard 15-second timeout: the contract probe runs once with retries disabled, the boot `/me`
read has one retry, and both are tied to the validation `AbortSignal` (a newer validation
aborts the previous one). Regular actions keep the 15-second timeout.

Two native paths bypass `session-fetch` by design: HLS playback (`VideoEngine` /
`expo-video`) and phone offline downloads (`File.createDownloadTask`). Both take URLs derived
by the SDK from the validated server origin (`playbackSessions.getPlaylistUrl`,
`downloads.getFileUrl`), never a URL built from user input, and attach the session cookie
explicitly. Keep media and download URLs server-derived so the app-level policy and cookie
scoping stay authoritative; do not construct these URLs from arbitrary response fields.

## Dependency rules

1. `platforms/*` may import `common/*`. Never the other way around.
2. `platforms/phone` and `platforms/tv` never import each other.
3. `common` never imports a router tree or a platform module.
4. Code used by one surface lives in that platform, even when it is logic rather than UI.
5. Route files are entry points: a guard or options plus an import of the screen. The screen
   itself lives in `screens/`.

Rules 1-3 and route parity are enforced by `bun run check:architecture`.

## Where new code goes

| You are adding                        | Put it in                                                             |
| ------------------------------------- | --------------------------------------------------------------------- |
| a pure helper                         | `common/lib`                                                          |
| a hook or model used by both surfaces | `common/features/<area>`                                              |
| a hook used by one surface            | `platforms/<surface>/features/<area>`                                 |
| a screen                              | `platforms/<surface>/screens` plus a thin route                       |
| a visual primitive for one surface    | `platforms/<surface>/ui`                                              |
| a genuinely shared primitive          | `common/ui`                                                           |
| a shared domain model                 | `common/features/<area>`, never a UI component                        |
| a native module                       | implementation in `platforms/<surface>/features`, adapter in `common` |

## Lifecycle

**Rule of two.** New code starts on one surface. It moves to `common` only when a second
surface actually uses it. `common` is not a staging area.

**Changes.** A behavior fix (playback, session, sorting, errors) belongs in `common` and is
verified on both builds in the same PR. A visual fix stays in `platforms/<surface>/ui`.
An intentional difference between surfaces gets a short comment explaining why.

**Demotion.** When shared code is used by one surface only, move it back to that platform.
When nothing uses it, delete it; `knip` reports unused files and exports.

**Parity.** Both router trees expose the same routes unless a difference is deliberate and
listed in `scripts/check-architecture.ts`. A feature added to one surface either lands on the
other in the same PR or is explicitly marked as surface-only.

**Releases.** One version, two APKs (phone and TV) with the same versionCode. Changelog
entries are grouped by version (`# vX.Y.Z`) and, within a version, under `###` sections
picked from `### Features`, `### UI`, `### Fixes`, `### TV fixes`, `### Performance` and
`### Settings` — a version carries only the sections it has entries for, and their order
varies. Entries that touch only one surface carry a `[tv]` or `[phone]` prefix, including
entries under `### TV fixes`.

## Adding another surface

The layered layout leaves room for `platforms/desktop` later, but no empty platform directories are created in advance. Expo web is not a supported target: the native session fetcher sends the session as an explicit `Cookie` header, which browsers forbid, and the SDK client uses `credentials: "omit"`. A web build would need its own cookie-session transport (`credentials: "include"`, no manual `Cookie` header) instead of reusing `common/api/session-fetch.ts`.

A new native surface is added when it is actually built:

1. add `platforms/<surface>/app` as a router root selected in `app.config.ts`,
2. reuse screens through `common`, never by importing another platform,
3. keep native-only modules behind capability adapters in `common` (the `VideoEngine`
   component / `EngineVideoRef` seam in `video-engine-types.ts` is the reference pattern).

Tablet is not a separate surface: iPad and Android tablets run the touch build, so tablet
work is responsive layout inside `platforms/phone`. Tablets (smallest side ≥ 600dp) unlock
landscape at runtime and use wider grid columns; phones stay portrait via
`useDeviceOrientationPolicy` while `app.config.ts` allows rotation in the native config.
Narrow iPad Split View / Stage Manager windows (shortest side below 600dp) take the phone
layout and portrait lock by design, and the orientation policy is applied in a root-layout
effect after the first frame.

TV sizing comes from `platforms/tv/ui/tv-scale.ts`: base tokens are defined at the 960×540dp
reference and scaled by the window's shortest side (clamped 0.75–1.5), with a 5% overscan floor
on the safe margins; named per-screen layout widths, heights and icon sizes use the same `tvSize`
helper. Inline spacing, small progress-bar/hairline heights and server image request widths stay
fixed. TV text keeps fixed 10-foot sizing (`allowFontScaling={false}`) so system font scaling
cannot reflow the remote-driven layout.
