# v0.2.0

### Features

- **Android TV app** — a dedicated landscape design for TV with a left navigation rail, a full-screen home backdrop with shelves, details, search, collections, profile, settings, sign-in and a remote-driven player. It ships as its own APK (`ReelVault-TV-<version>.apk`) next to the phone APK.
- **Updates for phone and TV** — the app picks the release file for its own variant, so a phone never downloads the TV build and the other way round. Installs of 0.1.0 keep updating to the phone APK. The TV updates screen shows the download address for the Downloader app.

### Fixes

- **"Movie ended" shown right after pressing play** — the player reported the end of the video before the source had loaded, and marked the title as watched. The end is now ignored until the video is ready.
- **Playback started in the middle of the movie** — growing HLS playlists were treated as a live stream. Playback now starts at the beginning, or at the resume position.
