<div align="center">

<img src=".github/assets/banner.png" alt="ReelVault App" width="1200">

# ReelVault App

**Your media server, in your pocket.**

[![CI](https://github.com/ReelVault/app/actions/workflows/ci.yml/badge.svg)](https://github.com/ReelVault/app/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/ReelVault/app?style=for-the-badge&color=00E676)](https://github.com/ReelVault/app/releases)
[![Docs](https://img.shields.io/badge/docs-reelvault.org-00E676?style=for-the-badge)](https://reelvault.org)
[![License](https://img.shields.io/badge/license-GPL--3.0-blue?style=for-the-badge)](LICENSE)

[Docs](https://reelvault.org) · [What you get](#what-you-get) · [Getting started](#getting-started) · [Scripts](#scripts) · [Releases](#releases-and-in-app-updates) · [Repositories](#repositories)

</div>

The mobile app for [ReelVault](https://github.com/ReelVault/reelvault), the self-hosted media server. Connect to your server on your home network and browse, search and watch your library from your phone or TV, with progress, subtitles and settings tied to your profile. It's built with Expo and React Native from one codebase for iOS, Android and Android TV.

> **Status: in development.** The app isn't released yet, so you build it yourself for now.

## What you get

| What you get                                | How it works                                                                                                                                                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 🎬 **Your library on your phone**           | Browse libraries, including local-video libraries, with genre and sort filters. Collections, genres and people with their filmography are one tap away.                                                                        |
| 🔎 **Search everything**                    | One search across titles, people, collections and genres, powered by the server's `/v1/search`.                                                                                                                                |
| ▶ **Playback that remembers**               | Plays through the server's HLS streams with resume, audio and subtitle tracks (AD, SDH and forced labels), skip markers and next-episode playback. Pin, unpin or remove entries from Continue Watching.                        |
| 👨‍👩‍👧 **Profiles with PINs**                   | Switch profiles with PIN protection where it is set. Manage names, PINs, avatars, creation and deletion, including kids profiles with a badge and PIN-protected switch rules.                                                  |
| 🔔 **Watchlist, history and notifications** | Keep a watchlist and watch history, read notifications, and see the server's announcement banner, which you can dismiss.                                                                                                       |
| ⚙️ **Settings from your phone**             | Change playback automation, subtitle style, audio language mode, theme, HDR and bitrate, plus password, 2FA and sessions.                                                                                                      |
| 🔄 **Updates in the app**                   | On Android the app checks the latest release, downloads the APK in the app with progress and checksum verification, then opens the system installer. The phone notifies when an update is ready; the TV shows an in-app badge. |

The admin panel stays in the web app.

## Getting started

Requirements:

- [Bun](https://bun.sh) 1.4 or newer
- `@reelvault/sdk` 1.4.0: until 1.4.0 is published to npm, the local sibling package at `../sdk` is copied into `node_modules`, the same workflow the server uses
- A ReelVault server that the device can reach on your network
- Xcode for iOS builds, or Android Studio for Android builds

```bash
bun install
```

The app uses custom native modules, so [Expo Go](https://expo.dev/go) is not enough. Build a development client once for each device:

```bash
bun run android         # Android: builds, installs on the connected device and starts Metro
bunx expo run:ios       # iOS (macOS only)
```

Then start the dev server:

```bash
bun run start
```

When the app opens, enter your server address and sign in. `http://` and `https://` both work: plain HTTP is allowed for self-hosted LAN servers, for example `http://192.168.1.20:3030`. A bare IP address defaults to `http://` for private/local addresses.

## Scripts

| Command                                               | What it does                                                            |
| ----------------------------------------------------- | ----------------------------------------------------------------------- |
| `bun run start`                                       | Start the Expo dev server                                               |
| `bun run android`                                     | Build, install and start the dev client on the connected Android device |
| `bun run ios`                                         | Start and open the app on an iOS device (macOS only)                    |
| `bun run typecheck`                                   | Type-check with `tsc`                                                   |
| `bun run lint`                                        | Biome check                                                             |
| `bun run lint:ox`                                     | oxlint, type-aware                                                      |
| `bun test`                                            | Unit tests                                                              |
| `bun run build:android` / `bun run build:android:dev` | Build a standalone release APK for testing (needs a keystore)           |
| `bun run build:android:dev-client`                    | Build a local dev-client APK that needs Metro                           |
| `bun run release:check v0.3.0`                        | Check that a release tag is valid before you push it                    |

`bun run build:android` (also available as `bun run build:android:dev`) builds the `release` variant locally. The result is `android/app/build/outputs/apk/release/app-release.apk`: it contains the JS bundle, so you can copy it to a phone, install it with `adb install android/app/build/outputs/apk/release/app-release.apk`, and use it without a computer or a running Metro server. Release APKs are built by CI from the release keystore configured in the repository; for a local test build use `bun run build:android:dev-client`, which needs no keystore.

`bun run build:android:dev-client` builds the `debug` variant instead. That APK is for iterating with Metro over USB or LAN: it contains no JS bundle, so it only works while the dev server is running. Its output is `android/app/build/outputs/apk/debug/app-debug.apk`; start Metro with `bun run start -- --host lan` and enter `http://<computer-ip>:8081` once in the dev client launcher.

Local builds only package `arm64-v8a` native libraries, which keeps the APK small enough to copy to a phone. Set `ANDROID_ARCHS` to build other ABIs, for example `ANDROID_ARCHS=armeabi-v7a,arm64-v8a bun run build:android`.

`scripts/android-build.ts` runs the same Gradle build on Linux, macOS and Windows, and `bun run android` uses it too. It finds the Android SDK in `ANDROID_HOME` (or `ANDROID_SDK_ROOT`), falling back to the default Android Studio location for your OS: `~/Android/Sdk` on Linux, `~/Library/Android/sdk` on macOS and `%LOCALAPPDATA%\Android\Sdk` on Windows. It also enables native access for the JVM automatically when the JDK is version 22 or newer. Set `ANDROID_HOME` once if your SDK lives elsewhere. The native project is generated by Expo: when the `android/` folder is missing, the build script runs `expo prebuild` first. After changing `app.config.ts` or native dependencies, run `bunx expo prebuild --platform android --no-install` again.

Lint must pass without suppression comments. [AGENTS.md](AGENTS.md) describes the code standards and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) the project structure and lifecycle.

## Releases and in-app updates

Releases are published as version tags (`vMAJOR.MINOR.PATCH`), and the version in `package.json` is the version the app reports. Check a tag locally before pushing it:

```bash
bun run release:check v0.3.0
```

On Android the app asks GitHub for the latest release of this repository. A release is offered as an update only when it is newer than the installed build, is neither a draft nor a pre-release, and has an APK attached. The Updates page shows that release's changelog.

The download button fetches the APK for the current variant (phone or TV) into the app cache, verifies its SHA-256 digest when GitHub provides one, and opens the system package installer. Android still asks for the usual install confirmation. The APK is signed with the same release key as the installed build, so app data survives the update.

On phones, the app can check for updates in the background and posts a local notification when a new version or a downloaded APK is ready. Android TV has no notification shade, so it shows an in-app badge and the update notice on the home screen instead.

Builds up to 0.2.0 only link to the release page, so moving to the first version with the in-app updater is a one-time manual install. Later releases update in place. Publishing a release is covered in [docs/RELEASING.md](docs/RELEASING.md).

## Repositories

| Repository                                                      | What it is                                          |
| --------------------------------------------------------------- | --------------------------------------------------- |
| [reelvault](https://github.com/ReelVault/reelvault)             | The server                                          |
| [website](https://github.com/ReelVault/website)                 | Web and desktop client                              |
| app (this repository)                                           | Mobile client, in development                       |
| [sdk](https://github.com/ReelVault/sdk)                         | Typed TypeScript SDK, published as `@reelvault/sdk` |
| [plugins](https://github.com/ReelVault/plugins)                 | Official plugins and their catalog                  |
| [plugin-template](https://github.com/ReelVault/plugin-template) | Starting point for a new plugin                     |
| [installer](https://github.com/ReelVault/installer)             | Installers, Docker setup and release bundles        |
| [reelvault.org](https://github.com/ReelVault/reelvault.org)     | Documentation site                                  |

## License

GPL-3.0-only. See [LICENSE](LICENSE).
