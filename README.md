<div align="center">

<img src=".github/assets/banner.png" alt="ReelVault App" width="1200">

# ReelVault for Android and Android TV

### Your own movie library, in your pocket and on your TV.

[![Download](https://img.shields.io/badge/⬇_Download_APK-00E676?style=for-the-badge)](https://github.com/ReelVault/app/releases/latest)

[![Latest release](https://img.shields.io/github/v/release/ReelVault/app?color=00E676)](https://github.com/ReelVault/app/releases/latest)
[![CI](https://github.com/ReelVault/app/actions/workflows/ci.yml/badge.svg)](https://github.com/ReelVault/app/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-GPL--3.0-blue)](LICENSE)

</div>

This app connects to **your own** [ReelVault server](https://github.com/ReelVault/reelvault). It does not include any movies.

> [!NOTE]
> The app is young (version 0.x), so expect some rough edges. Please [report them](https://github.com/ReelVault/app/issues).

## Install

1. [Set up a ReelVault server](https://github.com/ReelVault/reelvault#install) and [allow other devices to connect](https://github.com/ReelVault/reelvault#watch-anywhere).
2. Open the [latest release](https://github.com/ReelVault/app/releases/latest) and download one file:

   | Your device            | File                         |
   | ---------------------- | ---------------------------- |
   | Phone or tablet        | `ReelVault-<version>.apk`    |
   | Android TV / Google TV | `ReelVault-TV-<version>.apk` |

3. Open the file. Android asks you to allow installing from this source. Allow it, then install.
4. Start the app, enter your server address (for example `192.168.1.20:3030`) and sign in.

Later updates appear inside the app, so you only do this once.

> [!TIP]
> No iPhone app is available to download yet. On iPhone, open your server's address in Safari.

### Server addresses, HTTP and certificates

- **Private LAN HTTP is allowed with a warning.** Loopback, RFC 1918 private IPv4 ranges,
  link-local, Tailscale/CGNAT (`100.64.0.0/10`), IPv6 ULA/link-local, local domain suffixes
  (`.local`, `.lan`, `.home`, `.home.arpa`, `.internal`, `.localdomain`, `.localhost`) and
  single-label hostnames default to `http://` and show a cleartext warning before connecting
  and on the sign-in/saved-server screens. Other hosts default to `https://`.
- **Public cleartext HTTP is refused.** `http://` to a non-local host is rejected when adding
  a server and is never sent; a previously saved public-HTTP server shows the blocked-cleartext
  notice until it is replaced. The dev-only opt-in is `NODE_ENV=development` with
  `EXPO_PUBLIC_ALLOW_INSECURE_HTTP=1`.
- **Self-signed or local-CA HTTPS:** install the CA as a trusted user certificate. On iOS,
  install the CA profile and enable full trust under Settings → General → About → Certificate
  Trust Settings (the app relies on system trust and does not pin certificates). On Android
  release builds, user CAs are trusted only for local domain suffixes listed above, so use a
  local DNS name (for example `nas.lan`) rather than a raw IP when serving a local-CA
  certificate; debug builds trust user CAs app-wide. When the runtime preserves recognizable
  certificate details (error text or common iOS numeric codes), the app reports a certificate
  error with local-CA guidance instead of a generic "unreachable" message; otherwise it falls
  back to the generic network error (best-effort heuristic; localized native messages may not
  match).
- **Platform cleartext config:** Android's network security config permits cleartext at the
  platform level because Android cannot express private IP ranges in domain rules; the app's
  URL policy enforces local-only HTTP. iOS release ATS is scoped to local networking and the
  same local suffixes.
- **HTTPS proxy and session cookies:** the app picks the session cookie name from the server
  address scheme it was given: `https://` sends `__Secure-better-auth.session_token`, while
  `http://` sends the plain `better-auth.session_token`. When ReelVault runs behind a trusted
  HTTPS-terminating reverse proxy (`APP_TRUSTED_PROXY_COUNT`) that reports HTTPS to the server,
  the server expects only the `__Secure-` cookie; connecting to that deployment with an
  `http://` address sends a cookie the server rejects. Use the public `https://` address in
  the app for proxied servers, and plain `http://` only for a LAN server reached directly over
  HTTP.

## What you can do

- 🔎 **Browse and search** your movies, shows, people and collections.
- ⏯️ **Keep watching** where you stopped, on any device.
- 💬 **Pick audio and subtitles**, skip intros and jump to the next episode.
- 📥 **Save titles on your phone** and watch them offline.
- 👨‍👩‍👧 **Switch profiles**, with PINs and kids profiles.
- 🔔 **Keep a watchlist** and get notifications.

Server administration stays in the web app.

## For developers

Built with Expo and React Native, one codebase for iOS, Android and Android TV.

<details>
<summary><b>Run it from source</b></summary>

You need [Bun](https://bun.sh) 1.5.0 or newer, a ReelVault server on your network, and Android Studio (or Xcode on macOS).

```bash
bun install
```

The app uses custom native modules, so [Expo Go](https://expo.dev/go) is not enough. Build a development client once per device:

```bash
bun run android         # builds, installs on the connected device and starts Metro
bunx expo run:ios       # macOS only
```

After that, `bun run start` starts the dev server.

</details>

<details>
<summary><b>Scripts</b></summary>

| Command                            | What it does                                       |
| ---------------------------------- | -------------------------------------------------- |
| `bun run start`                    | Start the Expo dev server                          |
| `bun run android`                  | Build, install and start the dev client on Android |
| `bun run ios`                      | Build and open the app on iOS (macOS only)         |
| `bun run typecheck`                | Type-check                                         |
| `bun run lint` / `bun run lint:ox` | Biome / oxlint                                     |
| `bun test`                         | Unit tests                                         |
| `bun run build:android`            | Standalone release APK (needs a keystore)          |
| `bun run build:android:dev-client` | Debug APK that needs Metro                         |

</details>

<details>
<summary><b>Building APKs</b></summary>

`bun run build:android` produces `android/app/build/outputs/apk/release/app-release.apk`. It contains the JavaScript bundle, so it runs without a computer:

```bash
adb install android/app/build/outputs/apk/release/app-release.apk
```

For a test build without a keystore, use `bun run build:android:dev-client`. That debug APK (`android/app/build/outputs/apk/debug/app-debug.apk`) only works while Metro runs: start it with `bun run start -- --host lan` and enter `http://<computer-ip>:8081` in the dev client launcher.

- Local builds package only `arm64-v8a`. Set `ANDROID_ARCHS` for more, for example `ANDROID_ARCHS=armeabi-v7a,arm64-v8a`.
- The build script finds the Android SDK in `ANDROID_HOME` (or `ANDROID_SDK_ROOT`), or in the default Android Studio location.
- The `android/` folder is generated. After changing `app.config.ts` or native dependencies, run `bunx expo prebuild --platform android --no-install`.

</details>

### Environment variables

`EXPO_PUBLIC_*` values are inlined into the shipped JavaScript bundle, so never put a secret
behind that prefix; `tests/public-env-guard.test.ts` enforces the allow-list.

| Variable                          | Meaning                                                                                                                                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_UPDATE_REPOSITORY`   | GitHub `owner/repo` used for in-app update checks. Defaults to `ReelVault/app`; a malformed value falls back to the default.                                                                                      |
| `EXPO_PUBLIC_UPDATE_API_URL`      | `https://` URL returning the latest release JSON. Defaults to `https://api.github.com/repos/<repository>/releases/latest`; non-HTTPS, credential-bearing or malformed values fall back to the repository default. |
| `EXPO_PUBLIC_ALLOW_INSECURE_HTTP` | Development-only `1` (together with `NODE_ENV=development`) that permits public cleartext HTTP for local testing. Ignored in production builds.                                                                   |

### Where things are

| Folder                                       | What is inside                                                     |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `src/common/api/`                            | Server connection and session, built on the SDK                    |
| `src/common/features/`                       | Hooks and stores per feature: player, downloads, session and so on |
| `src/common/ui/`, `design/`, `i18n/`, `lib/` | Shared components, design tokens, translations and helpers         |
| `src/platforms/phone/`                       | Phone routes (`app/`), screens and components                      |
| `src/platforms/tv/`                          | The same for Android TV                                            |
| `tests/`                                     | Unit tests, named after the module they cover                      |

Phone and TV never import each other, and `common/` imports neither. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Code standards: [AGENTS.md](AGENTS.md).

## License

GPL-3.0-only. See [LICENSE](LICENSE).
