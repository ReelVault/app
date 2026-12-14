# v0.6.0

### Fixes

- **Genres, libraries, playlists, remote and insights say when their refresh fails** — when a background refresh fails but the loaded list or stats stay on screen, those screens (phone and TV) now show the error with a retry instead of presenting the old data as fresh.
- **The remaining lists and settings say when their refresh fails too** — profiles, an open playlist, person and collection headers, security sessions, playback preferences, the Up next limit and the update check now show the error with a retry when their background refresh fails but the loaded data stays on screen, on the phone and on TV.
- **Home, TV playlists and TV profiles keep their content when a refresh fails** — a failed background refresh no longer replaces the whole home screen (including Continue Watching), an open TV playlist or the profile cards with a full-screen error; the loaded content stays and the error offers a retry instead.
- **Details says when its parts fail to load** — when the playback, media-file, cast or similar-titles requests fail, those sections now show an error with a retry instead of vanishing, and a disabled Play button explains that its details could not be loaded, on the phone and on TV.
- **Update links and sharing say when they fail** — the manual-download and release buttons on the updates screen, sharing a title, and sharing the playback-capabilities report now show an error instead of doing nothing when the device cannot open or share them.
- **Playback errors speak your language** — when the video engine itself fails, the online, TV and offline players now show the app's own failure message instead of the raw engine text in English.
- **The surprise pick says when it fails** — tapping it offline, or when the randomly picked episode has no file to open, now shows an error instead of looking like a dead button.
- **Settings buttons say when they fail** — sharing the playback-capabilities report and picking a new avatar now show an error instead of doing nothing when building the report or opening the photo picker fails.
- **Sign-in screens speak your language** — login, registration, two-factor verification and profile selection now show the app's own message for every failure instead of the server's English text.
- **The player tap layer has a name for screen readers** — tapping the video to show or hide the controls announces itself instead of an unnamed button, in both phone players.
- **An announcement link that cannot open says so** — tapping a server announcement whose link fails to open now shows an error instead of doing nothing.
- **The offline player pauses in the background** — leaving the app or locking the screen now pauses offline playback and saves the position right away instead of playing on or losing a few seconds; the seek buttons also announce themselves in the current language.
- **Continue Watching actions on the home screen say when they fail** — pinning, marking watched, resetting progress or dismissing now shows an error instead of silently leaving the dialog unchanged.
- **TV person and search offer a retry when more items fail to load** — a failed next page in a filmography or in search results keeps the loaded grid and shows a retry button instead of ending the list silently.
- **TV lists offer a retry when more items fail to load** — a failed next page keeps the loaded grid and shows a retry button instead of ending the list silently.
- **A failed watchlist toggle says so** instead of failing silently.
- **Notification categories can be turned off before notifications are granted** — the switches are no longer disabled while the permission is missing.
- **Subtitles show up again** — tracks built into the video file never appeared, on the phone or on TV; the app now loads their text from the server, and image-based tracks, which have no text, are no longer offered.
- **You can leave the server list** — opened from the "no connection" or "session expired" screen, going back did nothing on the phone and closed the app on TV; it now returns to the start screen, where the offline downloads are.
- **The offline notice stays out of the way** — it was a wide bar that stayed on screen and covered content and subtitles; it is now a small note at the top that fades after a few seconds and never appears over the player.
- **Offline means downloads only** — the app no longer saves the library, home shelves or watchlist on the phone to show them without the server; with no connection it shows the connection error and the servers list, and only titles already downloaded to the phone can be played or managed. The saved-data screen entry is gone, so nothing shows another profile's or server's cached titles after a restart.
- **Saved copies stay reachable after their download is removed on the server** — copies saved on this phone now appear under "Saved on this phone" on the downloads screen even while the server answers, so they can be played or removed instead of only showing up once the connection drops. A failure to read the saved-copies index now says so (with a retry) instead of reading as an empty list.
- **The downloads list loads past the first page** — downloads are fetched page by page with a Load more button (and a retry when a page fails), so older downloads are reachable and manageable instead of stopping at the first 20.
- **Saved copies stay reachable behind server errors and the empty state** — copies saved on this phone now also appear below the server error (when the server has no downloads to show) instead of vanishing behind it, and a failure to read the saved-copies index is shown with its retry even when the server list is empty, instead of reading as "no downloads".
- **Very old sign-ins must sign in again once** — sessions saved by very old app versions are no longer carried over into the current format; after updating from such a version the server is added and signed in again once. Titles and downloads already on the phone are untouched.
- **The phone player is full screen** — the clock and status icons no longer sit on top of the video.
- **Buttons show that they were pressed** — on the phone a pressed button shrinks and dims; on TV the OK key plays a short press animation, in the player too.
- **The watchlist button updates right away** — it kept offering "add" for about two minutes because the old answer came from the device's HTTP cache. Ratings, watched marks and other changes no longer show stale for a few seconds either.
- **Unknown links open the app** — an old or mistyped `reelvault://` link now lands on the app's start screen for your session instead of the router's unmatched-route page.
- **"Saved on this phone" matches what can be played offline** — a file left without an entry in the downloads index (for example after the index was damaged) no longer reads as saved with a Play button that ends at a missing-copy screen; it can be saved again instead.
- **Removing a copy saved on the phone reports failures** — a failed removal now shows an error instead of silently leaving the list unchanged, and one job's server action no longer disables the buttons of every other download card.
- **Player controls stay while you scrub or pick audio/subtitles** — scrubbing the timeline, an open audio or subtitle picker, or the chapter list no longer lets the controls fade and cut the gesture short after a few seconds.
- **Seeking on the phone tells you where you landed** — double-tapping to skip 10 seconds now shows the target time, and a seek that fails shows an error instead of silently snapping back.
- **Screen readers can use the player controls** — the play/pause button announces its action, and the timeline reads as a slider you can adjust in 10-second steps.
- **Chapters open at the chapter you are in** — the highlighted chapter follows playback while the list is open, and the list starts scrolled to it.

### TV fixes

- **[tv] Toasts show on TV** — confirmations and errors from actions (clearing watch history, playlist edits, adding to a playlist, settings changes) now appear at the top of the screen for a few seconds instead of never being shown. When the offline notice is showing, toasts sit below it instead of covering it.
- **[tv] The subtitle and audio picker keeps the focused track in view** — with many tracks the panel now scrolls to the option under the focus (including the currently playing one when it opens) instead of leaving it off-screen while the arrows move through it blind.
- **[tv] A long subtitle or audio list lands on the focused track at once** — when the focused option sits far down the list, the picker now scrolls far enough to reach it (row spacing included) and re-aims at the option once it is on screen, instead of stopping a few rows short on the first jump and only catching up when the focus moves.
- **[tv] A failed seek says so** — rewinding or fast-forwarding that fails now shows an error over the player instead of the position preview simply vanishing; automatic intro, credits and recap skips that fail now show an error instead of silently not skipping, on the phone as well.
- **[tv] Clearing watch history confirms itself** — a successful clear shows a confirmation and a failed one shows an error, like on the phone, instead of the list simply emptying or a dimmed line under the title.
- **[tv] Initial focus skips cards that cannot be opened** — when a grid opens with items the remote cannot land on (such as episodes in Upcoming), focus starts on the first openable title instead of relying on a fallback.
- **[tv] Upcoming episodes are not focusable** — episode cards still show when they air, but the remote skips them like on the phone; only movies open, so pressing OK on an episode no longer does nothing.
- **[tv] Hold to seek faster** — holding left or right (or rewind, fast-forward, the 10-second buttons) moves a marker along the progress bar in steps that grow from 10 seconds to 2 minutes, and playback jumps once when you let go.
- **[tv] A wide tile with the logo on the TV home screen** — the app now ships a launcher banner instead of showing up as a small icon with its name under it.
- **[tv] Opening a series no longer crashes the app** — episode requests now include their media files, which the server omits otherwise (the phone app used the same request).
- **[tv] The side rail opens only when you press left** — up/down and focus fallback can no longer land in it, it closes after you pick a destination, and its highlight keeps a margin on the right.
- **[tv] Left and right stay on their line** — pressing right at the end of a row no longer jumps to another row, lists keep off-screen items focusable, and returning to a screen restores the focused item.
- **[tv] Home and details open with a fullscreen hero** — an arrow at the bottom shows there is more below. The details hero is darker, so the buttons stay readable over bright artwork, and its copy sits in the middle of the screen.
- **[tv] The home hero recommends titles** — it rotates through five "for you" picks every ten seconds, with play, details and add-to-list, instead of following the focused card.
- **[tv] Confirmations, rating and "add to playlist" open as centered dialogs** — back closes them; clearing the watch history moved to the right of its title.
- **[tv] Secondary actions are round icons** that show their label when focused, so the details actions stay on one line.
- **[tv] The side rail hides what scrolls under it**, except over a hero; entering it lands on the current or last used section.
- **[tv] Posters carry the "New season" and "Recently added" labels** the phone and web already show.
- **[tv] Libraries and Playlists are in the side rail** — both were only reachable through other screens.
- **[tv] Focused buttons are no longer cut off** in the search sidebar, settings and other scrolling lists.
- **[tv] Playlist titles are visible again** — the rows of an open playlist showed only the poster.
- **[tv] Safer defaults** — every confirmation starts on Cancel, and an empty watchlist offers a way back home.
- **[tv] Focus lands where you expect** — screens open on their main action or first title (collections on the filter field), confirmations and pickers take focus, the update screen moves from "Download" to "Install" by itself, and after a button disappears focus goes to the one that replaced it.
- **[tv] No more on-screen back button** — the remote's back key does that, as the Android TV guidelines recommend.

### Features

- **Playlists** — the phone and TV app can list, create, rename and delete playlists, open one, remove or reorder its titles, and add the current title to a playlist from the details actions.
- **Trending, Top 10 and a surprise pick** — the home screens gain a Trending shelf, a ranked Top 10 shelf, and the phone home a random-pick action that opens a random title; the existing shelves keep their order and the new ones request only the card fields they render.
- **Genre and person screens ask for posters only** — their grids request the poster as the only image kind, so the backdrops and logos of each title are not downloaded.
- **Collections in search** — phone and TV search now list matching collections next to titles and people, and open them directly.
- **Filter collections** — the phone and TV collections screens have a filter field that searches collections by name on the server.
- **Search history** — the search screen on phone and TV remembers recent queries and opened results, shows them as chips before you type, and has a clear action. Submitting a query or opening a result saves it.

### Performance

- **The offline player no longer re-renders its screen twice a second** — the position lives in a playback clock that only a small time label subscribes to; the engine callbacks are stable and the file stat is resolved once per id instead of on every render.
- **The next-episode button renders only when its state flips** — it derives the near-end boolean from the playback clock through `useSyncExternalStore` instead of subscribing to the raw position, so it no longer re-renders twice a second while it stays hidden.
- **The scrubber drag no longer runs layout per frame** — the fill scales on the X axis from its left origin and the thumb translates instead of animating `width`/`left`, so a drag frame only touches transforms; the solid fill inside the clipped track is pixel-identical and the TV player already uses the pattern.
- **A collection's grid no longer waits for its header** — the items query starts from the route id with the sort mode of the cached collections list row, so opening a collection from the list saves a full round trip; a cold deep link has neither and keeps waiting for by-id, as before. Verified on the phone.
- **A details action refetches only what it changed** — rating and watched state invalidate the progress query (and continue-watching), watchlist the by-id query, instead of every query under the `details` prefix (by-id, progress, media files, seasons). Jank around the watched toggle over 10 runs per arm: 1.47% vs 1.96% median (overlapping distributions); up to 4 refetched queries drop to 1-2.
- **The app does not wait for its fonts** — the 7 TTFs are embedded natively through the `expo-font` plugin, so `useFonts` is no longer a second startup gate beside session hydration. A/B on the phone (6 runs per arm): startup median 766 → 743.5 ms, 752.5 ms on re-measure (13.5–22.5 ms, 2–3%), startup jank 13.4% → 12.56%; the tab bar is pixel-identical to the previous build (screenshot diff 0.00%).
- **The JS bundle defers module evaluation** (`inlineRequires` in the Metro config): Expo leaves it off, the React Native template enables it, so a module is evaluated at its first use instead of at import. A/B on the phone (6 runs per arm): startup median 823.5 → 776.5 ms (−47 ms, 5.7%), startup jank 12.56% → 11.91%; the home screen and the details screen were opened on-device afterwards with no errors.
- **The update check runs once instead of twice** — the foreground refresh now refetches the shared query instead of mounting a second `useAppUpdate` instance beside the banner's, so the duplicate observer, MMKV read and phase effects are gone. Structural change, not separately A/B'd; same banner and same update flow.
- **The first frame does not wait for the safe-area insets** — the provider starts from the native window metrics instead of withholding the tree until the inset event arrives, so the ready subtree mounts in one commit. A/B on the phone (6 runs per arm): `TotalTime` median 803 → 809 ms (noise), startup jank 12.80% → 11.70% with a tighter spread; no regression.
- **Persisted queries write once per frame instead of once per fetch** — the MMKV cache write is coalesced into one flush (50 ms), reads see the pending value, and a lost flush can only drop a few milliseconds of a cache the next fetch rebuilds. Startup A/B on the phone (6 runs per arm): `TotalTime` median 834 → 824.5 ms and startup jank 13.40% → 12.73%, both inside the run-to-run spread; kept as no-regression hygiene.
- **The phone shell stops re-rendering the navigator on navigation** — the stack subtree and its overlays are memoized, so the pathname subscriptions of the shell and tab bar no longer cascade into the navigator. Tab-navigation jank measured 0% in both arms, so the win is structural (fewer committed components), with no visual or behavioral change.
- **Inactive phone tabs stop rendering** — the tab navigator freezes a screen when it loses focus (the root stack already did), so a background tab keeps its state but costs no render work. Same screens, same state.
- **An unreachable server no longer holds the splash for half a minute** — the first session read uses an 8-second timeout with one retry instead of the general 15-second one, so the unreachable screen appears after ~20 s instead of ~34 s (measured on the phone against a host that accepts but never answers). A reachable server is unaffected.
- **Fewer re-renders in the home and grid cells** — list cells own their press closure behind a memo boundary (the closure used to be new per cell on every parent render), the shared date formatters are built once instead of per history row, and the phone home mounts its rails one frame after the hero like the TV home. A/B on the phone (6 runs per arm, same release build): startup median 792.5 → 801.5 ms and home-scroll jank 2.47% → 2.50%, both inside the run-to-run spread; kept as no-regression re-render hygiene.
- **The TV side rail stops re-rendering its items on every navigation** — each item's press handler is stable, so moving between sections commits only the two items whose active state changed instead of all four.
- **The JS bundle is stored uncompressed in the APK** — Hermes bytecode is memory-mapped instead of inflated at startup (Expo's own default). Cold starts (`am start -W` TotalTime, 12 runs per arm across two alternated rounds on the phone): median ~904 → ~774 ms; PSS unchanged (~257 MB), native heap ~72 → ~68 MB; the APK grows ~3.1 MB (41.5 → 44.6 MB). Same UI, same screens.
- **Details follows the per-resource API** — a title request returns the core row plus only the relations the screen asks for (watchlist state, images, genres, collection, cast, seasons, media files), so each section keeps loading on its own and nothing unread is shipped. The community rating label is gone from the hero because the by-id route no longer carries it (the rating system is being removed).
- **Downloads update from the socket instead of a 5-second poll** — progress events patch the cached download list in place and a terminal event refreshes it once, so the fallback poll runs every 30 seconds instead of 5 (12 → 2 requests per minute while a download runs) and only while a job is active.
- **The player asks the playback view only for the sections it reads** — episode, markers, subtitles, progress, next episode, chapters and the subtitle delay; unread sections (actions, segments, segment modes) are no longer computed or sent (about 310 B of a 3.3 KB view on the sampled file, more for segmented streams).
- **The remote reads the duration from the session** — the playback session summary now carries the media duration, so the remote screen no longer makes a separate request per file just to label the seek bar (the removed duration read was 210 B).
- **The browse filter chips ask only for their blocks** — the browse screen requests just the genres and decades of the filter options instead of all thirteen blocks (3.4 KB → 1.6 KB raw, 1.6 KB → 0.6 KB gzip from the same response).
- **The home screen asks for three discover lists, not six, and only the fields it draws** — it read six lists with their full records in one query and used three of them. Now recommendations, recently added movies and recently added shows are three requests with a card projection (plus the overview the TV hero shows): the hero and the first rail appear when recommendations answer, and the recently added rails fill in as theirs do.
- **The details screen does not wait for the episodes** — the episode tree is its own request, so the poster, the Play button and the actions draw before every episode of a long series has been read.
- **The details screen does not wait for the cast** — the cast list is its own request (4 fields per person), so the poster, the actions and the episodes draw first and the cast section fills in.
- **Phone images reuse their cache, and the hero mounts one slide** — phone poster, episode, avatar, backdrop and collection images now use the memory-and-disk cache like the TV build and skip the cross-fade when the bitmap is already cached, so a recycled cell reuses the decoded image instead of decoding it again. The home and library hero pagers render only the visible page and its neighbour instead of all five, and the 6-second rotation pauses while the screen is not focused or the app is in the background. Same images, same sizes, same look. Measured on a mid-range Android phone release build (fresh process, 6 runs per side after install settles): PSS 256.7 MB → 240.5 MB, Graphics 75.9 MB → 68.3 MB, native heap 76.4 MB → 68.2 MB; frame jank unchanged (median 3.58% → 3.48%).

- **A dead server address gives up in about 34 seconds** instead of waiting minutes — the API client now has an explicit 15-second timeout and one retry, like the probe client already had. Measured from launch to the unreachable screen against an address that accepts but never answers: 125 s → 33.7 s.
- **Phone poster rows stop re-rendering unchanged cells** — card models are cached by metadata identity and the card component and list render callbacks are stable, so scrolling, refetching or opening a sheet no longer rebuilds every visible card. Median janky frames while flinging the home rows: 3.59% → 3.18% on the same release build (p90 and p95 unchanged).
- **The remote-control screen stops polling the server** — while a session was playing it asked the server 24 times a minute even though live updates already push every change; it now keeps a 30-second fallback poll. Measured with a counting proxy against a playing TV: 23 → 2-3 requests per minute, with commands still refreshing immediately.
- **Less startup work** — only the active language catalog is evaluated instead of all seven, the MMKV stores open on first use instead of at import, and the realtime heartbeat wakes only at its next deadline instead of every second.
- **Installing an update reads the APK once instead of twice** — the SHA-256 of a downloaded update was recomputed on install even though the file had not changed; the verified digest is reused for the same file, so the installer opens sooner (the cold-start cached file still verifies as before).
- **The release APK is 852 KB smaller** — React Native's GIF and WebP decoders are no longer bundled; every image in the app already renders through expo-image, which has its own decoders. Same pictures, same sizes.
- **Pages start painting before their lower sections arrive** — the phone home hero renders from the recommendations instead of waiting for continue-watching (which only fills the hero when recommendations are empty), the phone settings NextUp query starts in parallel with preferences instead of after them, the phone search genres load after the first paint, and on TV the below-fold shelves are withheld until the first frame while the hero backdrop is prefetched as soon as recommendations resolve. TV side-rail and footer destinations also prefetch their first page on focus (debounced), so Select often opens with data already there.
- **The player reuses the chapters it already fetched** — the playback view that starts the session already carries the chapter list (built by the same server mapper as the old chapters endpoint), so the player no longer makes a separate chapters request on open. The chapter sheet behaves the same: no chapters → no button.
- **The details screen shows its hero first and fills the rest in** — the page no longer waits for one composite response. The hero renders from the title request alone (with watchlist state), while resume progress, the play suggestion, the rating and the watched state load together in parallel, the episode tree loads for series and the file list for movies, and cast and similar titles stay independent. Each section appears as its data arrives, so the first useful paint no longer waits for the slowest section. It also follows the new per-endpoint API instead of the removed composite details call.
- **Realtime frames carry one copy of each event** — the socket subscribes with `compact=1`, so the server stops building the duplicated legacy fields (`payload`/`occurredAt` alongside `data`/`timestamp`). The handlers read the same envelope as before.
- **The watchlist opens with a fraction of the data** — the watchlist page asks for its entries and then one batch of card fields, instead of the hydrated stream that shipped every title's full record (cast, crew, images, providers) because hydration ignores field projection. Five entries: 18,364 → 3,080 B raw, 6,974 → 1,687 B gzip (−76%). Same order, same titles, same cards, two small requests instead of one large one.
- **Company lists and the remote's duration read only what they show** — the companies list requests id, name and image id (51,822 → 17,656 B raw, 13,572 → 7,651 B gzip for 200 companies) and the remote control reads the playing file's duration as a single field (3,260 → 210 B raw, 1,811 → 210 B gzip per file).
- **The play shortcut asks for only what it needs** — pressing play on a card without a known file fetched the whole details view for the title; it now asks only for the media files and smart-play sections with the metadata id. A movie drops from 57 KB to 1 KB raw (15.7 → 0.7 KB gzip), a series from 146 KB to 31 KB (18.3 → 3.7 KB gzip), and the response parses in a fraction of the time.
- **The details screen downloads only the fields it shows** — the details request projects the metadata fields the screen reads (title, type, overview, release date, rating, genres, collections, cast names, characters and photos, image ids) instead of the whole record. A movie details response drops from 57 KB to 11 KB raw (15.7 → 6.4 KB gzip, −59%) and parses in 9.5 µs instead of 52.4 µs (Bun); a series drops from 146 KB to 107 KB raw with its metadata object 45 KB → 3.8 KB (−91%) and parses in 84 µs instead of 104 µs (its episode list dominates the payload). Query keys, cache times and screens are unchanged.
- **Subtitle parsing is three times faster** — the SRT parser now scans the document once with character codes instead of splitting it into blocks and lines and running regexes per timestamp. A 1,000-cue track parses in 0.27 ms instead of 0.82 ms (Bun 1.4.5), with a 2,000-document fuzz corpus proving the cues are identical to the old parser.

### Fixes

- **Cookies land only on the server that sent them** — a response still in flight while another server becomes active no longer writes its cookies into the new server's session; they are kept on the server the request started from. A failed cookie write (for example a locked secure store) or a misbehaving session listener also no longer turns a successful response into a failed request — the rotation stays in memory and the next response writes it again.
- **A rotated session survives a restart** — parallel cookie writes are queued now, so a slower older snapshot can no longer overwrite the newest session saved on the phone.
- **Switching servers keeps the new server's identity** — a slow session check belonging to the previous server or profile no longer overwrites who is signed in (or reports the new server unreachable) after a switch, sign-in, profile change or sign-out, so the screens always show the current server's user. A sign-out, connect, switch or server removal still waiting on its push release likewise no longer acts on the server that replaced it meanwhile.
- **A local network without internet is not offline** — only the link itself now decides whether the device is online, so a home server stays usable while the internet connection is down; an unreachable server is still reported on its own.
- **Details stops paging on a broken cursor** — if the server repeats a cursor or never ends the list, the episode tree stops after a bounded number of pages and the episodes section shows an error with a retry button instead of requesting pages forever or silently disappearing.
- **Notifications name the show, the episode and the counts** — new-episode, library-change and digest notifications are translated with the parameters the server sends (show title, season and episode numbers, item counts, library name) on the phone and TV notification lists and in phone push presentations, instead of a humanized English key without them.
- **Server admin alerts are translated with their readings** — a failed update install names the component, backup verification and staleness alerts have their own titles, and memory and disk alerts show the rounded percent the server measured, in the app language instead of an English key.
- **Local notifications are not duplicated by a burst of events** — phone presentations are serialized now, so the same notification arriving twice at once is shown once, and different notifications in a burst cannot lose each other's delivered mark.
- **Interrupted offline saves no longer strand files or lose the working copy** — a download lands in a temporary file first and replaces the saved copy only once it is complete (the previous copy is restored if the replace fails, and also when the app was killed mid-replacement: the surviving copy is put back when the downloads list next opens), and the offline folder is swept of temp and unknown files that no saved copy or running download owns.
- **Offline playback resumes where it stopped** — the offline player remembers the position on this phone and seeks back to it, hides its controls while playing, and replays from the start at the end; it also only plays copies saved in the downloads index, so a file merely named by a link no longer plays. It now also keeps the screen awake during offline playback like the online player, and a playback failure offers a retry that resumes where it stopped instead of a dead end.
- **The app language follows the first supported system language** — if the first preferred system language has no translation, the next supported one is used instead of falling back to English straight away.
- **Dates and sizes follow the app language** — history and notification dates, update sizes, title ratings and download sizes are formatted in the selected translation's locale instead of the device's, so they no longer disagree with the rest of the screen.
- **A failed server search no longer reads as an empty network** — when the LAN scan itself fails, the phone and TV connect screens say the search failed instead of claiming no servers were found; discovery answers are accepted only from the discovery listener itself, and one bad packet no longer ends the scan early.
- **TV home keeps the focused shelf in view** — when the list cannot scroll straight to a shelf it has not rendered yet, TV home estimates the offset from the shelf heights measured so far and lands on the shelf once it lays out, instead of stopping at an average-height approximation.
- **Push registration recovers without an app restart** — when the server quietly refuses the device (push disabled there, or the device limit reached) or the push token is temporarily unavailable, registration is retried when the app next comes to the foreground; a refusal is retried at most every 15 minutes, so the server is not hammered.
- **A scan that could not send any probe reports failure** — with networking off, LAN discovery now says the search failed instead of claiming no servers were found in the network.
- **Quick Connect checks no longer stack up on a slow server** — each authorization check is scheduled only after the previous one finishes (a check can hang up to the client's 15-second timeout, longer than the 3-second interval), failures back off up to 15 seconds, and polling stops when the code expires instead of ticking on empty.
- **Expanding a long season mounts episodes in pages** — the episode list mounts the next batch of 25 per tap instead of every episode (and its image) at once, so a series with hundreds of episodes no longer freezes the details screen.
- **Offline positions belong to the copy that earned them** — sweeping an orphaned offline file now forgets its playback position too, replacing a saved copy starts it from the beginning, a save that finishes after switching servers is no longer filed under the new server, and the offline player keeps its stored position when the engine fails before the first load instead of overwriting it with zero.
- **The card includes are typed as the literal they are** — the SDK widened the include union with `rating`, so the shared constant is `Array<"images">` (one constant serves the metadata and discover lists) and fits every endpoint's narrower include union. `rating` itself is only accepted by `GET /metadata` and the app draws no card ratings, so nothing new is requested.
- **The persisted query cache is versioned** — entries saved under another buster are discarded instead of being restored into a query whose data shape changed (the one-off `hasNextPage` crash after an install pointed at rows from older SDK contracts). The buster follows the installed SDK version (plus a shape counter for app-side persisted changes), so an SDK update discards stale entries on its own.
- **The history list requests the records it draws** — the watched-history rows are core by default and the server prunes every relation that is not included, so the list now asks for `metadata`, `episode` and `backdrop`; without them every row threw on its title. Verified on the phone: history renders its rows.
- **The embedded fonts keep their names on iOS** — iOS resolves a font by PostScript name (`Figtree-Regular`) while Android uses the asset file name, so the family constants pick the name per platform; the TV build embeds only the five fonts it loaded before, so its rendering is unchanged.
- **The details watchlist flag tolerates a missing state section** — the SDK still declares `state` optional, so the read goes through the optional value instead of assuming the field projection makes it required.
- **The card lists ask for their images** — the SDK list rows are now the title core plus opt-in fragments, so every list that draws a poster requests the `images` include beside its field projection (home shelves, discover top 10, popular, library/genre/person/company grids, catalog filters, collection items, watchlist cards and the TV side rail). Typecheck is clean on the rebuilt SDK dist, and the rebuilt app opens home and details on the phone.
- **The details progress asks for its episode and file records as includes** — the SDK's playback-progress read is now the core item plus opt-in `episodes`/`fileProgress`, so the request names both and the screen's type is the item response; the resume bars and per-episode progress keep the same data.
- **The details progress read asks only for the sections it draws** — following the SDK's projected playback-progress query, the request names the status, the episodes, the file progress and the current item, and the screen's progress type is exactly that projection.
- **The playlist detail asks for its metadata include as a list** — the SDK types the include values, so `listItems` gets `["metadata"]`; the playlist keeps the same titles and cards.
- **The details progress read follows the SDK's projected query** — `me.getPlaybackProgress` takes `{ metadataId }` now that the response projects its fields; the resume bars and the play button keep the same data.
- **Person pages follow the core person row** — `GET /people/:id` now returns the core row and the image only when requested; the phone and TV person screens draw the avatar from the core image id and never displayed the relation, so their header types were narrowed to the by-id response (same look, no extra image request).
- **Collection pages keep their hero preview** — the item count and the collage poster come from the cached collections list, since the per-collection route no longer carries them; a cold deep link shows the page without the collage poster and fills the count from the items list.
- **The TV home lists its shelves in the same order as the phone** — continue watching, popular, recommended, trending, Top 10, recently added movies, recently added shows.
- **The player tolerates absent playback-view sections** — subtitles and progress are read defensively, since the SDK types them as optional.
- **The app follows the SDK request pipeline** — the client no longer passes the removed GET-response-cache option; identical concurrent requests are still deduplicated by the SDK.
- **A company shows all of its titles** — the company screen listed at most 100 titles in one request; it now loads them page by page as you scroll, using the same card fields as the other grids.
- **A library of any size reads to the end** — library grids continue from the server's cursor instead of a page number, so a library with more than 10,000 titles no longer stops at the server's offset ceiling.
- **The watchlist and the company list show everything** — the watchlist asked the server for its default first page (20 titles) and never for the next one, and the company list stopped at 200 names, so the end of the alphabet was missing. Both now load page by page as you scroll (36 titles and 60 companies per page, the watchlist count reads the server total), and only the first two watchlist pages are saved for the next first paint.
- **The phone navigation bar is always visible** — it moved out of the main tab group into the root layout, so it no longer disappears on details, collections, libraries and other screens opened from a tab. It stays hidden only on the player, connection and sign-in screens.
- **The TV side rail is always visible** — the rail lives in the root layout, so it stays on details, collections and the other screens outside the main group; it is hidden only during playback.
- **The TV home "Libraries" tile opens libraries** — it showed and opened genres.
- **TV content no longer runs off the left edge** — pages, grids, shelves, settings, details hero, cast and episodes use the same left offset as the rail, so inputs and buttons stay inside the safe area.
- **The TV filter and search fields keep focus while typing** — poster grids no longer remount their header when the result list becomes empty.
- **TV details can be scrolled past the cast** — with an actor focused, the D-pad now moves down to similar titles instead of jumping back to the top. The details sections are a plain scroll view, so the focused row is never unmounted by virtualization.
- **TV details open one panel at a time** — the rating and add-to-playlist panels no longer open together; opening one closes the other, so the D-pad has a single column of controls to move through.
- **Disabled TV buttons no longer stop the D-pad** — a TV control that is disabled (busy, an empty form, nothing to play) is skipped by focus instead of sitting under the focus ring.

# v0.5.1

### Features

- **Remote control rebuilt** — each playing session is a card with its poster, title, status and mode (direct play or transcoding), a seek bar with elapsed and total time, play/pause (resume was missing before), 10-second back and forward, a volume slider with mute, and Stop. A button in the header ends every session after a confirmation, and the screen tells you when the player did not receive a command. Content is centered and capped at a readable width instead of stretching across the screen, and the card updates immediately while the player confirms.

### Performance

- **TV screens render only what is on screen** — the TV home, shelves, poster grids, details, cast and episode rows now mount a small window around the viewport instead of every item, with fixed-size rows measured up front. The home screen no longer keeps every shelf mounted at once, and the TV details screen is a virtualized list of sections. The same tuning was applied to the TV notifications list, which also translates and formats each row once per list instead of once per redraw.
- **Posters and backdrops are requested at the size they are shown** — cards ask the server for a 360 px poster and a 720 px backdrop instead of the original artwork, and list images keep a memory-and-disk cache with the fade skipped when the image is already cached. Decoding multi-megapixel originals for a 120 px TV card was the largest image cost on low-end boxes.
- **The TV side rail no longer blocks navigation** — its width, scrim and labels animate on the UI thread with Reanimated instead of the JS thread, and rail items are memoized so moving focus between them re-renders only what changed.
- **Typing in TV search no longer redraws the results** — the text field owns the raw input and the 300 ms debounce, so the results grid and sidebar update when the query settles, not on every character.
- **The player re-renders only the parts that change** — the video engine is memoized, subtitles and the progress bar subscribe to the positions they actually display, the seek toast lives in an external store instead of React state, and the controls hide timer resets without a state update per remote key.
- **Held seeks collapse to the newest target** — holding the seek button no longer queues every repeat into an unbounded chain of server seeks; only the latest target is applied once the previous seek settles.
- **Playback resumes after a short rebuffer** — the player now requires 5 seconds of buffer to resume instead of the 1-second default, and it no longer restarts the stream when only the session cookie rotates.
- **TV focus keeps the artwork still** — focusing a poster or landscape card no longer scales the whole card, which re-rasterised the bitmap every frame; the focus ring alone marks the selection. The side rail expands with transforms instead of animating its width, so nothing relayouts while the D-pad moves.
- **TV details opens lighter** — the details screen memoizes its hero model and shelves, mounts fewer cast cards in the first batch, and decodes non-hero images at a lower priority.
- **TV lists keep their rows** — browse, library, search, upcoming and history build their item arrays once per data change, so a D-pad move no longer rebuilds and re-renders every row.
- **TV home hero swaps without re-rendering the screen** — the focused hero lives in a small store that only the backdrop and the hero copy read, so moving the D-pad no longer re-renders the shelves and the whole home screen.
- **TV rail without flicker** — the side rail waits 80 ms before collapsing, so moving between rail items no longer collapses and re-expands it, and its items stop re-rendering on every focus change.
- **TV focus without React work** — moving the D-pad across a shelf or grid re-rendered every focused card and stacked a new 140 ms animation on each move. The ring and scale now run on the native driver, the previous animation is stopped first, and focusables that only show the ring skip the React render entirely.
- **TV cells that stay put** — poster and tile cells no longer rebuild their card model and press handler on every list render, so unchanged cells are skipped.
- **Player controls mounted once** — the two full-screen scrims and the control gradients are created when the player opens, not on every show and hide of the controls, which removes a JS-thread hitch during playback. Buttons and panel rows are memoized, so a D-pad move re-renders only the two that change.
- **TV images reuse their cache** — episode, cast, tile, hero and avatar images no longer cross-fade again when they come from the cache, and they use the memory and disk cache with downscaling.
- **TV lists render less** — notifications, chip rails and the player panel use a small window and batch size, and a focused chip is scrolled into view only when it leaves the visible range.
- **TV starts about 0.9 s sooner** — the animated logo intro still plays on every launch, but on TV it runs in 750 ms instead of 1250 ms, hands over from the native splash without the 140 ms pause and fades out in 200 ms. Session hydration now starts when the root module loads instead of after the first render.
- **TV details open with their data** — focusing a card for 250 ms prefetches its details and similar titles, so opening it renders the full screen on the first frame instead of a loading state followed by the content. The details backdrop is requested at 1280 px instead of 1920 px (about 10 MB less memory after repeated opens).
- **TV build drops the phone-only native modules** — camera (with the ML Kit barcode scanner), image picker, notifications, background task, task manager and screen orientation are no longer linked into the TV APK (32.6 MB to 26.5 MB) and their JS imports resolve to an inert stub in the TV bundle. Native start-up is about 125 ms faster (about 1275 ms vs 1400 ms from process start to JS). Shared code must keep calls to these modules behind `isTvBuild`.

### Fixes

- **The seek bar thumb sits on the track** — the draggable thumb was drawn above the bar instead of on it.
- **Changing audio or subtitles no longer tears down the video surface** — when a playback session is recreated, the player stays mounted on the last stream until the new one is ready, so there is no black flash or full reload in between. End and error events from the released stream are ignored during the swap.
- **The phone PIN field accepts digits only, and both platforms unlock the same way** — non-digits are stripped as they are typed, and the unlock button follows the same rules on phone and TV. Short legacy PINs still submit; the 4-digit minimum applies only when creating or editing a PIN.
- **One download action no longer disables every TV download card** — each card shows its own busy state, like on the phone.
- **The TV build no longer ships the camera and photo-picker modules** — those plugins are phone-only, which trims the TV APK and its native startup surface.
- **Decoders are judged by what they sustain, not by what the vendor claims** — the Android capability probe asks each decoder whether it can hold 1080p at 30 fps instead of trusting its profile/level table, which many TV SoCs understate or leave empty, and it treats every decoder that is not software-only as hardware, so many TV boxes no longer lose HEVC, VP9 or AV1 direct play. Software-only video decoders are still ignored for the HD codecs. VP8, MPEG-2 and MPEG-4 part 2 are never claimed: the server delivers fMP4 HLS, which the player does not decode for them even when a decoder exists (verified on a TV).
- **10-bit HEVC and HDR10 direct play is back on some TVs** — the `OMX.MS.HEVC.Decoder` is no longer excluded for Main10. It played 10-bit films and an HDR10 clip without errors on a TV (Android 11) with the current player, and the decode-failure fallback covers a regression, so these titles are no longer transcoded to SDR H.264.
- **Dolby and DTS audio over HDMI counts as supported** — AC-3, E-AC-3, TrueHD and DTS are claimed when the sink accepts them as passthrough, not only when the device has a decoder, so TVs without a Dolby or DTS licence stop forcing an audio transcode.
- **HDR is sent to the server** — the app now reports HDR10 and HLG passthrough when the display and a 10-bit HEVC decoder both support it, and re-reads the display on every playback so a TV that reports HDR only after HDMI connects is picked up. Before, the server always tone-mapped to SDR. iOS and tvOS now probe VideoToolbox, AudioToolbox and the display instead of using a fixed list.
- **A stream the device cannot decode falls back to a transcode** — when the player fails on a direct-stream session, the app recreates it with safer capabilities and resumes at the same position instead of showing an error. The renderer named in the error decides what is demoted: a failing audio decoder only costs an audio transcode and keeps direct video, a failing video decoder drops HDR, 10-bit and AV1/VP9 claims first, then falls back to the conservative H.264/AAC set. The fallback applies to that title only and lasts until the app restarts, so one undecodable file does not demote the rest of the library.

### Settings

- **Share playback capabilities** — Settings → Data has a new action that shares a plain-text report of what the app tells the server and what the device's decoders and display report, to diagnose a device that transcodes or fails to play something it should handle.

# v0.5.0

### UI

- **Downloads badge** — the Downloads entry in the profile, on the phone and on TV, shows a badge when a download has finished, and opening the downloads screen clears it.
- **Floating tab bar** — the bottom tab bar floats just above the system gesture bar, with rounded corners and small side margins. Screens stop above it, so no list or content is hidden behind the bar.
- **Centered home buttons** — the Categories, Collections and Upcoming buttons on the home screen are centered and have a translucent background with a subtle border, so they stay readable over the artwork.

### Fixes

- **LAN discovery accepts the shorter server reply** — a discovered server now needs only its id and address, so a server that no longer announces a name, version or API contract version still appears in the list.
- **A seek before the duration is known never goes negative** — rewinding near the start of a title whose duration was not loaded yet asked the player for a negative position. The target is clamped to zero now, while a positive target is still kept when the duration is unknown.

### Performance

- **One secure-store write per response** — a response that rotates several cookies (session, profile, unlock) wrote the whole server list to the secure store once per `Set-Cookie`. The cookies are now applied together and persisted once, and a response that re-sends the cookies already stored writes nothing: three headers cost one write instead of three, and two unchanged responses cost zero instead of two.
- **Faster subtitle parsing** — a subtitle block is scanned once instead of being split, filtered and searched repeatedly, markup is only stripped when it is present, and an already-ordered track is not sorted again. A 5,000-cue track parses in 3.4 ms instead of 4.2 ms (24% faster, Bun 1.4.5); cue lookup stays at ~18M ops/s.
- **Scrubber drags without React re-renders** — the thumb and fill follow the finger through Reanimated shared values, so a drag no longer re-renders the component on every touch move: the seek is written back once on release (or cleared once on cancel).

# v0.4.1

### UI

- **Recent searches** — the search screen lists your last searches for the active profile, and tapping one fills the search box. "Clear history" empties the list. The history stays on the device, and each profile keeps its own.
- **New QR scanner look** — the scan screen opens with a short explanation and a scan button instead of the camera. The camera then sits in a rounded frame with corner markers and a hint, a detected code gets an outline around it, and "Type the code instead" returns to the code field.
- **Quick connect in the profile** — approving a sign-in on another device is the first entry in the profile's Account section, instead of being buried in Settings. The screen opens with a code field, and the camera starts only when you tap Scan QR code.
- **TV grid rows aligned** — on TV, a last row with fewer posters than the row (for example, the search results) no longer spreads its posters to the screen edges. Partial rows keep the same columns as the full rows above them.

### Fixes

- **Offline copies play past the first second** — the offline player kept reloading the video on every progress tick and jumped back to the start.
- **Steadier playback** — quick repeated seeks are now all applied in order instead of the second one being lost, the reported length no longer shrinks after resuming mid-title, and a stray end-of-video event far from the real end no longer marks the title as watched on the phone.
- **No crash while the player closes** — the player ignores events that arrive while it is being closed, which could crash it.
- **Subtitles on overlapping lines** — a long subtitle that overlaps shorter ones now stays on screen for its full time.
- **Signing out the wrong server** — a late "signed out" reply from a server you already left no longer ends the session on the one you switched to.
- **Notification links and text** — a notification can only open the app's own pages, and odd server texts such as "constructor" are shown as they are.
- **Switches and collection names** — the switch handle is visible when a setting is off, and long collection names use two lines.
- **Playback that matches the device** — on Android the app now asks the system which video and audio codecs the device can really decode, instead of always claiming everything (10-bit HEVC, AV1, DTS, Dolby). The server transcodes whatever the device cannot play, so titles that failed to start on TVs with limited decoders should now play.
- **10-bit HEVC on some TVs** — on TVs whose only 10-bit HEVC decoder is the unstable `OMX.MS.HEVC.Decoder`, playback failed with "Unexpected runtime error". The app no longer claims 10-bit HEVC there, so the server transcodes those titles.
- **Side margins on every page** — pages such as Quick connect, the quick connect scanner and the session-expired and unreachable screens had no space at the sides. The shared screen now sets the side margin for every page, so the spacing matches across the app.
- **Plainer wording** — the Quick connect, signed-in devices, two-factor and video quality texts were rewritten in everyday language, and the statistics say "1 dzień" rather than "1 dni".
- **Release notes without the link line** — the update screen no longer shows the "Full Changelog" link line from the release notes.
- **Servers found on the local network** — the connect screens on the phone and the TV search the local network when they open and list the ReelVault servers they find, so the address does not have to be typed. The search button runs it again. Before, the search was never started, so servers on the network were not listed even when they answered.
- **Cast aligned with the page margin** — on the details page, the first cast photo now lines up with the "Obsada" heading instead of sitting further right, and cast names and roles are left-aligned under their photos.

# v0.4.0

### Features

- **Approve a TV sign-in from your phone** — Settings has a new entry for approving a sign-in on another device. Scan the QR code from the Quick Connect page and confirm, or type the code shown on the device.
- **New code on demand** — when a Quick Connect pairing code expires, the show-code screen on phone and TV offers a new code.
- **Quick Connect links are read in full** — a scanned or pasted link is checked for its code, its kind and an optional server address. Links with another path, without an http or https address, with more than one code, or with a server address that has a path, a query or user details are refused. A link for another server is reported as such and its code is never tried on the current server.
- **Offline start** — when the server cannot be reached, the unreachable screen offers saved downloads and the cached library, and Downloads lists the copies saved on the phone.
- **Confirmation for remote stop and phone removal** — stopping playback on another device from Remote and removing a copy from the phone now ask for confirmation first.
- **Unread count on Notifications** — the Notifications row in the profile shows how many notifications are unread.
- **Topics removed from the profile** — the Topics entry is gone, because nobody searches by topic and the list would grow very large.
- **Topics removed from the TV app** — the keyword browser is gone from the TV build too, matching the phone app.
- **Animated launch screen** — the app starts with the vault icon, which slides into place while the rest of the ReelVault logo is revealed outward from it on both sides, then lifts and fades into the app. The system splash now shows only the icon, so the hand-off has no jump. With reduced motion turned on, the logo appears without animation.

### Fixes

- **Library banner swipes** — the banner at the top of a library now swipes between titles, like the home banner.
- **Home header logo** — the home header shows the full ReelVault logo instead of a small icon next to the title.
- **Home rail order** — Popular and Recommended now come before Recently added movies and shows.
- **Cast names readable** — cast names and roles wrap onto two lines instead of being cut off.
- **Poster badges bold** — the "Recently added" and "New season" labels use a heavier font.
- **Poster spacing** — the gaps between posters in library grids and on the statistics page match the home rails.
- **App icon and logos** — the app icon is smaller on the app's dark background, and every ReelVault logo in the app uses the same yellow as the website.
- **Website colour scheme** — light and dark palettes now match the website one to one (backgrounds, surfaces, text, accent and status colours), including the icon background, notification accent and the TV interface.
- **Library order without restart** — the Libraries list refetches when it opens, so a reordered library list shows its new order at once.
- **Library images** — the Libraries list shows each library's uploaded image, with the type icon as the fallback.
- **Quick Connect countdown** — the show-code screen displayed "expired" for the first second. The remaining time now shows at once, in seconds under a minute.
- **Scanner stopped after one scan** — a failed scan no longer locks the camera. The same code can be scanned again after a few seconds.
- **Signed-in phone sent out of the scanner** — the scanner no longer redirects a signed-in phone to the home screen, and a login code can no longer replace the active session.
- **Camera permission** — the app asks for camera access only when it has not been decided yet. If access was denied, the scanner explains this and opens the system settings.
- **Sign-in errors hidden during Quick Connect** — if the session could not be set up after a code was accepted, the screen returns to the start with an error instead of waiting silently.
- **Pasted pairing links on the voucher field** — a pairing link pasted into the code field on phone or TV now asks for sign-in, instead of being sent as a login code.
- **Removing the active server** — the app kept the removed server's session. It now switches to another saved server, or to the connect screen when none is left.
- **APK checksum required** — an update is refused unless its release provides a SHA-256 digest that matches the downloaded APK.
- **Two-factor sign-in** — when the session could not be confirmed after an authenticator code was accepted, the app opened profile selection. It now shows an error instead.
- **Live updates recover from silent drops** — the app expects a reply to each heartbeat and reconnects when none arrives within 10 seconds. Before, a silently dropped connection could leave live updates stalled.
- **Quick Connect code type** — a code the server rejects as the wrong kind now gets a clear outcome instead of a generic error. A pairing code entered in the login-code field is explained and never approved from there. A login code entered on a signed-in phone asks for sign-out first.
- **Sign-in and server messages follow the app language** — errors on the sign-in, two-factor, connect and server screens were always shown in Polish. They now use the app language.
- **Scanning a Quick Connect code asks first** — a scanned pairing or voucher code is no longer approved the moment the camera reads it. The app names the action, the server and the account, and acts only after one tap. Typed codes still approve directly.
- **Push registration follows the active server** — a device that cannot be removed from its server is kept and removed the next time that server is active, instead of being forgotten when you switch servers. A session that ends by sign-out or expiry removes its device too.
- **Quick Connect start errors are translated** — when a code cannot be created, the phone and TV screens show a translated message for a rate limit, a lost connection or a server failure, instead of the server's own text.
- **Unreachable address gives up in 8 seconds** — connecting to an address that does not answer now reports the server as unreachable after about 8 seconds, and the Connect button is usable again. Server list checks use the same limit.
- **Downloads without a connection** — with no saved copies, Downloads shows its empty message when the server cannot be reached, instead of a connection error. Saved copies still open as before.
- **Saved data after an unreachable start** — "Show saved data" appears only when cached library data exists, and the offline banner shows while the app is showing it.
- **Quick Connect code messages** — an expired or unknown code, a code that was already used and a login code the server rejects each show their own message, when approving and when signing in.
- **Pasted pairing link on a signed-in phone** — the login-code field now asks you to approve the code in Settings, instead of telling you to sign out.
- **Translated errors on security and profile screens** — these screens show a translated message instead of the server's raw text. A sign-in that cannot reach the server shows the connection message.
- **Polish wording** — the server-default language option reads "Ustawienie serwera", and the home title uses the same capitalization as the tab name.
- **Server notification links stay inside the app** — presented and tapped notifications now share one allowlist of in-app routes, so a server link outside it (external, protocol-relative, backslash, admin, auth or player paths) falls back to Notifications instead of opening; playlist links now open the playlist.
- **The update check gives up on a silent GitHub connection** — the latest-release lookup times out after 15 seconds instead of hanging, and the failed check stays silent as before.

# v0.3.0

### Features

- **In-app updates** — the phone and TV apps now download the correct APK in the app, verify its SHA-256 checksum, and open the system installer. The update screen shows download progress, cancellation and clear errors. This is a one-time manual install for 0.2.0 users; later releases update in place.
- **Update notifications on phones** — a local notification appears when an update is available or downloaded. Background checks run through WorkManager and open the Updates screen when tapped.
- **Notification settings** — app-update, library, server and security notifications can be enabled separately from Settings.
- **TV update visibility** — the TV gets an update badge on the home screen and a direct Updates entry in the profile menu. It never requests phone notification permissions.

# v0.2.0

### Features

- **Android TV app** — a dedicated landscape design for TV with a left navigation rail, a full-screen home backdrop with shelves, details, search, collections, profile, settings, sign-in and a remote-driven player. It ships as its own APK (`ReelVault-TV-<version>.apk`) next to the phone APK.
- **Updates for phone and TV** — the app picks the release file for its own variant, so a phone never downloads the TV build and the other way round. Installs of 0.1.0 keep updating to the phone APK. The TV updates screen shows the download address for the Downloader app.

### Fixes

- **"Movie ended" shown right after pressing play** — the player reported the end of the video before the source had loaded, and marked the title as watched. The end is now ignored until the video is ready.
- **Playback started in the middle of the movie** — growing HLS playlists were treated as a live stream. Playback now starts at the beginning, or at the resume position.
