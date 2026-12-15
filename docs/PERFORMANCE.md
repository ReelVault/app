# Performance

Rules and references for keeping ReelVault fast on phones and on cheap Android TV boxes. The TV variant is the same codebase built with `EXPO_TV=1`, but the hardware is an order of magnitude weaker: treat every TV screen as a low-RAM, low-GPU target.

## Measure first

Never tune from a debug build. Debug React Native is 5-10x slower and Metro adds its own work.

- **Frame timing (Android):** `adb shell dumpsys gfxinfo app.reelvault.tv framestats`, or a Perfetto system trace from Android Studio. Work crossing a vsync boundary on `mqt_js` is a JS problem; on the UI/RenderThread it is a view/GPU problem.
- **JS profile:** Hermes sampling profiler through React Native DevTools (`j` in the Expo CLI, then the Performance tab), plus the React Profiler for commit timings.
- **Memory:** `adb shell dumpsys meminfo app.reelvault.tv`. Watch the Anon + Swap and Graphics columns, not just the total.
- **Bundle:** `EXPO_ATLAS=true npx expo export --platform android` for each variant, then compare the phone and TV bundles.
- **Repeat navigation:** script home -> details -> player -> back a hundred times on the cheapest stick and graph RSS. TV apps are never restarted, so leaks grow forever.

Budget: 16.7 ms per frame shared by JS, UI and GPU. On a 1 GB TV stick, aim for under 280 MB total memory (Anon + Swap under 160 MB, Graphics 30-40 MB).

## Lists

- Phone screens use `@shopify/flash-list`. TV screens use `FlatList` with explicit tuning: `windowSize={2-3}`, `initialNumToRender`, `maxToRenderPerBatch`, `updateCellsBatchingPeriod`, and `getItemLayout` when item sizes are fixed.
- Never disable virtualization to make focus or scrolling work. `initialNumToRender={data.length}` mounts the whole screen; fix the focus logic instead.
- Keep item components small, memoized, and fed with stable props. A new object or closure per render defeats `memo`.
- Recycle keys on images inside cells: `recyclingKey={item.id}`.
- On TV, smaller windows are usually better: D-pad movement is discrete, not a fling.

## Images

- Always request the size you display: the server resizes through `/v1/images/:id?width=...`. A 120x180 poster must not decode a 2000 px original. Use the `resolveImageUrl` / `pickImageUrl` helpers.
- Set `cachePolicy`, keep `allowDownscaling`, and use `recyclingKey` in lists.
- `transition` cross-fades cost GPU time per cell; skip them for list cells (`skipOnCacheHit`) and keep them for heroes.
- Prefer solid color or BlurHash placeholders over bitmap placeholders.

## Video

- `expo-video` uses ExoPlayer on Android. `bufferOptions` is applied as a whole object: `preferredForwardBufferDuration`, `minBufferForPlayback`, `maxBufferBytes`.
- `minBufferForPlayback` also becomes the resume-after-rebuffer threshold, so a low value turns a small hiccup into a stall/resume loop.
- Do not rebuild the player source when only headers change; keep request headers in a ref.
- Keep `timeUpdateEventInterval` modest and push UI subscribers to leaf components. Do not re-render the player surface per tick.
- Release the player and its surface when leaving playback, and on app background where the platform allows it.

## Animations

- Animate `transform` and `opacity` only. Width/height/top/left force layout every frame and cannot run on the native driver.
- Prefer the native driver; on TV keep focus animations short (about 120-160 ms) and avoid scaling large image layers.
- Cap the number of simultaneously animated views on low-end hardware.

## TV focus and input

- Focus events come from `Pressable` `onFocus`/`onBlur`; remote keys arrive as `onHWKeyEvent` through `DeviceEventEmitter`.
- Keep exactly one preferred focus per screen; make row ends stop rather than wrap; restore the last focused index per row when returning.
- Focus state in a screen root re-renders the whole screen on every key press. Keep it in the smallest component that needs it, or expose it through an external store.
- Avoid mounting/unmounting decorative views on focus; animate opacity instead.

## Reanimated 4 feature flags

Static flags are set in `package.json` under `"reanimated": { "staticFeatureFlags": { ... } }` and are baked in at build time, so they need a native rebuild (they do not work in Expo Go).

- `ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS` applies non-layout styles (opacity, transform, colors) straight to the native view instead of committing a ShadowTree update. On low-end Android TV it can visibly smooth focus and control animations. Caveat: a `Pressable` inside an `Animated.View` with an animated transform can lose `onPress`; use the Gesture Handler pressable there. Validate on a real TV before shipping.
- `USE_COMMIT_HOOK_ONLY_FOR_REACT_COMMITS` is on by default since 4.3; keep it.
- `DISABLE_COMMIT_PAUSING_MECHANISM` only pays off together with React Native's `preventShadowTreeCommitExhaustion` flag and a from-source RN build; not worth it here yet.

## Video tuning (expo-video)

- `timeUpdateEventInterval` (0.5 s here) feeds every progress subscriber; keep subscribers in leaf components, never in the player screen root.
- `bufferOptions` is applied as one object. `minBufferForPlayback` is also the resume-after-rebuffer threshold, `preferredForwardBufferDuration` trades startup latency for stall resistance, and `maxBufferBytes` caps memory on TV boxes.
- `maxResolution` caps ABR track selection: a 4K track on a 1080p stick is wasted decoder time and memory.
- `scrubbingModeOptions` plus `seekTolerance` make repeated seeks cheap while dragging; keep exact seeks for a single release.
- `surfaceType: "surfaceView"` (default) is the cheapest on TV; use `textureView` only when overlapping video views need it.
- `useCaching` is for downloads, not streaming.

## Images (expo-image)

- `decodeFormat="rgb"` (Android, RGB_565) halves bitmap memory for opaque artwork; only where banding is acceptable.
- `cachePolicy="memory-disk"` for list cells that come back, plain `disk` for one-off heroes.
- `priority="low"` for off-screen shelf images, `high` for the hero.
- `recyclingKey` must be stable per item and change with the source.
- In lists, `transition` should skip cached hits (`skipOnCacheHit: "all"`); a cross-fade per recycled cell is GPU time for nothing.

## Startup and bundle

- Keep the first route light, render cached data first, and defer network/IO that is not needed for the first frame.
- The root layout waits only for secure-store hydration before rendering the router; the `me` probe starts detached right after hydration and is not part of that gate. Do not add more work to the hydration gate.
- Seven font files load before the first frame. TV only needs the weights it actually renders.
- Avoid heavy module-scope work; it runs before the first render and defeats lazy loading.
- Import icons per icon (`lucide-react-native/icons/...`), never from the barrel.
- Import `Platform` directly from `react-native` where platform shaking matters; re-exporting it through a helper defeats tree shaking.
- Keep ESM `import`/`export` everywhere: `require`/`module.exports` cancels tree shaking for the module. Expo SDK 54+ shakes the production bundle by default.
- `inlineRequires` is only safe together with Expo tree shaking; do not enable one without the other.
- Only expo-image renders images in this app, so React Native's own GIF/WebP decoders are dead weight in the APK; disabling them is an app-size win, not a runtime one.
- React Compiler is enabled. Keep components Rules-of-React clean and do not add reflexive `useMemo`/`useCallback`; manual memoization is only for boundaries the compiler cannot see (memoized list cells, external stores).

## Measured on the reference TV

TV reference device: Android 11, 4× ARMv7, 1.8 GB RAM, 1920×1080 at density 320. These are short `dumpsys gfxinfo` samples - treat differences under ~5 points as noise.

Phone reference (Android 13, release 0.5.0, D-pad focus): median 24 ms, p90 31 ms, 15.8% janky by the modern metric (83% legacy), PSS 270 MB. The phone is not the bottleneck; the TV is.

Phone startup phase breakdown (`framestats`, one cold start of the 0.6.0 perf build, 107 frames): median 15.5 ms, p90 23.9 ms. The four worst frames (374, 338, 178, 94 ms) wait 368, 300, 171 and 72 ms before `SyncStart` - the main thread is still busy with earlier JS/UI work - while their draw and GPU parts stay under 23 ms. Startup is main-thread bound, not GPU bound, so only changes that reduce JS work at mount can move it.

Kept below the jank noise: the details mutations now invalidate only what changed - rating refetches the progress query; watched state refetches the progress query, continue-watching and the by-id query exactly; watchlist refetches the by-id query exactly - instead of the whole `details` prefix, which also refetched media files and seasons. Jank around the watched toggle over 10 runs per arm: 1.47% vs 1.96% median, distributions overlapping; the request fan-out drops from up to 4 queries to 1-2 by construction.

Kept (structural): a collection detail starts its items grid from the route id and the sort mode of the cached collections list row instead of waiting for the by-id query, removing one full round trip on every collection opened from the list. A cold deep link has neither and keeps waiting for by-id, as before. Verified on the phone: the collection screen opens with its header and all three grid cards.

Kept (structural): the scrubber animates transforms instead of layout - the fill scales on the X axis from its left origin and the thumb translates, so a drag frame no longer runs Yoga for `width`/`left`. The fill is a solid rectangle inside the clipped track, so the pixels are identical, and the TV player already uses the same pattern. The player controls are not exposed to the accessibility tree, so an exact drag A/B was not scriptable; the app stays up with no JS errors across a swipe.

Kept (structural): the next-episode button subscribes to a boolean derived from the playback clock (`useSyncExternalStore`) instead of the raw position, so it re-renders only when the near-end state flips instead of twice a second while hidden. The playback audit found no high-severity cost: steady-state playback draws no app UI frames (20 s on the phone: 0 frames), the clock is event-driven and deduped, and its listeners, timers, decoders and session teardown read clean.

Kept (structural): the offline player keeps its position in a playback clock instead of screen state - only the small time label subscribes - and resolves the synchronous file stat once per id; the engine callbacks are stable so the video element is not re-rendered on control toggles. Not exercised end-to-end on the device: reaching the screen needs a saved offline copy.

Investigated and closed without a change: search typing re-renders. A temporary render counter showed that typing one more character while results are shown caused zero renders of the result sections before the debounce settled (one after it) - React Compiler already memoizes the element, so there is nothing to fix.

Investigated and closed without a change: hero auto-rotation while offscreen. The rotation is already paused when the screen is not focused or the app is in the background; pausing it when the hero is scrolled out would need a scroll listener on home whose per-frame JS cost is larger than one 6 s timer, so it was not added.

Investigated and closed without a change: downloads per-event map. `applyDownloadProgress` clones only the updated job (the rest keep identity) and maps a handful of jobs per event; batching the updates into one flush per frame would save renders only during heavy progress bursts and cannot be measured with the tools here, so it was not added.

Investigated and closed without a change: startup ContentProviders. Removing WorkManager's initializer crashes at launch (expo-background-task reads it eagerly), and removing Firebase, MLKit and EmojiCompat together measured a 775.5 ms startup median against 760-770 ms baseline - no win, so nothing was deferred.

Investigated and closed without a change: shared skeleton pulse and remote poll gating. A shared pulse driver either synchronizes the skeleton phases (a visible change) or needs per-instance offset plumbing whose gain - a few native animation drivers during short loading states - cannot be measured here; gating the remote poll needs new WebSocket connection state in the realtime module for two requests a minute on a rarely open screen.

Investigated and closed without a change: parallelizing the playback session create with its view request. The create call sends the saved audio stream index that only the view response carries, so starting both together would begin playback on the wrong audio track; the serialization is the contract, not overhead.

Memory reference (cold start on home, phone): TOTAL PSS 257 MB (RSS 353 MB, Java heap 10 MB, native heap 70 MB, 598 views, 1 activity). A memory audit found the dominant retention is intentional architecture - the native stack keeps pushed screens mounted (`freezeOnBlur` suspends renders, not memory), the four tabs stay mounted for the session, and the details episode tree stays cached for the default 5 min `gcTime` after leaving. The realtime socket and its timers, the decoder map (capped at 128), search history (capped at 10), the cookie jar and every AppState/NetInfo/push subscription read clean. No code change: each actionable fix changes navigation or behaviour (push to replace, focus-gating tabs, shorter gcTime) or is unverifiable on this device (iOS image cache limits), so they need a product decision rather than a silent edit.

One non-reproducible startup crash was observed after an install: `TypeError: Cannot read property 'length' of undefined` inside TanStack's `hasNextPage` for an infinite query, then three clean starts. It pointed at rows of the persisted query cache restored under a query whose shape had changed; at the time the persister carried a `buster` so mismatched rows were discarded. The persisted query cache itself has since been removed entirely (offline now means downloads only, and no API responses are stored on the device), so the buster went with it.

Investigated and blocked: React Native feature flags (`enablePreparedTextLayout`, `enableAndroidTextMeasurementOptimizations`, `enableViewRecycling`, ...). `DefaultNewArchitectureEntryPoint.load()` already calls `ReactNativeFeatureFlags.override()` for the release level, and a second override throws "Feature flags cannot be overridden more than once" at startup (verified with a probe build that crashed on launch). The family cannot be set from the app until RN/Expo exposes a merge hook.

Release-mode `app.reelvault.tv.perf` build of this tree, before and after the TV pass:

| scenario                   | before               | after              |
| -------------------------- | -------------------- | ------------------ |
| startup, p90 / p95         | 600-650 / 750-800 ms | 53-85 / 150-200 ms |
| D-pad focus, median / p90  | 22 / 36 ms           | 21-23 / 34-38 ms   |
| hero swap, median / p90    | 26 / 40 ms           | 24-26 / 38-40 ms   |
| details open, median / p95 | 32 / 350 ms          | 24-57 / 200-300 ms |

Phase breakdown from `framestats`:

- Home D-pad focus is GPU-bound: of a 41 ms janky frame, sync 12.7 ms + swap 7.3 ms + GPU 10.8 ms, JS ~1 ms.
- Details open is JS/mount-bound: `prep` 188-258 ms of 320-390 ms frames.

Tried and rejected (kept out of the tree):

- `ANDROID_SYNCHRONOUSLY_UPDATE_UI_PROPS` static flag: focus 75-77% janky, the same as without it.
- Limiting the home dim overlay to the hero height: 72-75% janky, the same as full-screen 73-77%. Removing the layer entirely gives 63-69%, so the cost is the animated blended layer itself, not its area; dropping it is a product decision.
- Per-frame staggered mount of details sections: p95 200-250 ms but median 69-101 ms. The hero-first single-frame split is kept.
- Home below-fold query gating (below-fold lists `enabled` one frame after mount): startup median 792.5 → 808.5 ms and startup jank 23.6% → 26.6% on the phone, no win; reverted.
- Phone home as one sectioned FlashList (virtualized rails): the UI tree is identical, but startup median 811.5 → 820.5 ms and home fling jank 2.63% → 4.44%; the plain ScrollView scrolls smoother; reverted.
- Navigation inside a React transition (`router.setTransitionMode("always")`): details-open janky median 36.25% → 36.36%, p90 unchanged; no win; reverted.
- ART compile-mode probe (phone, `cmd package compile`): full `speed` is slower than the shipped `speed-profile` (startup median 789.5 vs 719.5 ms), so an app-specific baseline profile would only change what the profile covers, not the compile mode; the investment is deferred.
- `maintainVisibleContentPosition={{ disabled: true }}` on every phone list: home fling jank 2.35% → 2.47%, no measurable gain; reverted.
- Viewport-gating the cast and similar sections of details: with both requests disabled the details-open janky median was 38.3% vs 36.25% baseline (noise, no win), so the below-fold sections do not cost the open frame; reverted.
- `asyncRoutes` (lazy route components): startup median 801.5 → 862.5 ms on the phone, slower; reverted.
- Pre-restoring the persisted home queries during the splash (`queryPersister.restoreQueries` for `discover` and `continue-watching` at module scope, in parallel with the session check; historical — the persisted query cache has since been removed): startup median 825.5 → 820 ms and startup jank 12.57% → 12.79% over 6 runs per arm, both inside the run-to-run spread; no measurable win; reverted.
- Deferring the ready burst (realtime socket, push registration, update banner) one frame after first paint: a probe with the burst removed entirely measured a startup median of 744 ms against 770 ms with everything on, so the whole burst is worth at most ~3%; the one-frame gate reached 760 ms and 14.42% startup jank vs 770 ms and 13.87% - inside the spread. Delaying notification routing and push registration for no measurable gain was not kept.
- Hermes compiler flags `-g0` and `-lazy`: `-g0 -lazy` measured a startup median of 767.5 ms and `-g0` alone 768 ms, against 743.5-752.5 ms for the same build without them (both on the phone, 6 runs per arm). Lazy compilation costs on the startup path and stripping debug info buys nothing; reverted.
- Mounting the animated splash one frame after the static overlay (to keep Reanimated/Worklets out of the first commit): startup median 956 ms and 15.2% startup jank against 752.5 ms and 12.56%, worse. `requestAnimationFrame` runs before the paint, so the deferred tree still lands in the first frame's work and the extra mount pass is charged on top; reverted.
- Home leaf subscriptions (announcement banner and popular rail moved into components that own their hooks, with the shelf slot kept by an additive `keepEmpty` option): startup median 773.5 ms and 15.05% startup jank against 765.5 ms and 14.71% for the same build without it - no measurable win; reverted.
- Terser `compress.passes: 2` for the production bundle: the Hermes bytecode went from 5,066,000 to 5,065,932 bytes (68 B), no measurable effect, and the untyped minifier config fails the lint gate; reverted.

## December 2026 pass: Android 10 TV box (armeabi-v7a, 2 GB)

Device: TV test unit, Android 10, 32-bit ARMv7, 4 cores, 1920x1080 at density 320. Release build with a throwaway key as `app.reelvault.tv.perf`, local dev server through `adb reverse tcp:3030 tcp:3030` (the host firewall blocks the TV). Startup was timed with temporary `performance.now()` marks (removed).

Cold start, ms after the JS bundle starts (native start-up before it is ~1.1 s and unchanged):

| milestone                   | before | after |
| --------------------------- | ------ | ----- |
| modules evaluated           | ~220   | ~220  |
| home first rendered (cache) | ~690   | ~600  |
| splash gone                 | ~2980  | ~1700 |

Steady state was already fine: D-pad focus p90 9-10 ms, grid scrolling p99 11 ms with 0 janky frames. After repeated details opens the app sits at about 235-245 MB total PSS.

Tried and rejected on this device (no measurable gain, so not kept):

- `inlineRequires: true` in a custom Metro config: home first render ~690 ms vs ~680 ms.
- Embedding the fonts natively with the `expo-font` plugin and dropping `useFonts`: no change, because startup waits on session hydration (secure store + `me`), not on fonts.
- Warming the details and player route modules after home mounts: the first details open still showed a ~950 ms frame, so it is not module evaluation. That first frame remains unexplained; it needs a Hermes profile of the first navigation.
- `gfxinfo` on the details-open scenario is too noisy to separate (13-26 frames per sample, p90 65-150 ms across identical builds); judge details by the JS timeline instead: data in the first render, full content ~125 ms after mount instead of ~300 ms.

Follow-up pass (same device): what the TV build carried over from the phone, and what was measured.

- Phone-only modules (listed in `plugins/tv-excluded-modules.js`) are excluded from Gradle autolinking by `plugins/with-tv-autolinking-exclude.ts` and replaced by `plugins/inert-module-stub.js` in Metro when `EXPO_TV=1`. APK 32.6 MB to 26.5 MB, process start to JS 1400 ms to 1275 ms (7 runs each, alternated, after warm-up). The app JS graph itself was already lean: no phone route (`src/platforms/phone/app`) is in the TV bundle; `expo-router` (1.3 MB source), `react-native` (2.2 MB) and Reanimated (0.8 MB) dominate. The locale catalogs are loaded lazily: only the active catalog is evaluated at start, not all seven files (183 KB).
- ART compile filter: the app is installed as `speed-profile` (React Native ships its own baseline profile). Process start to JS: `verify` 1050 ms, current `speed-profile` 1017 ms, full `speed` 886 ms. An app-specific Baseline Profile can therefore win at most ~130 ms; the device profile dump is R8-obfuscated and would have to be mapped back and regenerated for every release, so it was not pursued.
- `react-native-tvos@0.88.1-0` as the `react-native` dependency: builds and runs, but process start to JS went from ~1265 ms to ~1700 ms (the phase between "JSI interop installed" and "Running main" took 887 ms vs 423 ms). Reverted. It would only be worth revisiting for `TVFocusGuideView` / native preferred-focus APIs, not for speed.
- Removing the details backdrop image changed nothing (worst cold-open frame still 150-200 ms), so the remaining hitch is the JS mount of the hero, actions and first two sections, not image decoding. It needs a Hermes profile to go lower.
- The ~950 ms first-open frame of the details screen did not reproduce once details are prefetched on focus; the worst cold-open frame is now ~150 ms (the single-frame mount of the hero and actions).

## December 2026 optimization pass (phone + TV)

Measured on the phone and TV test devices (release perf build, fresh process, 90-150 s after install so dexopt settles). A fresh install can show a 20+ MB PSS transient from dexopt/JIT - let it settle and discard the first sample, or A/B alternates will lie.

Kept:

- Phone list-cell images use the memory-and-disk cache and skip the cross-fade on a cache hit; hero pagers window to the visible page plus neighbour; hero rotation pauses when the screen is not focused or the app is in the background. Medians over 6 runs per side: PSS 256.7 -> 240.5 MB, Graphics 75.9 -> 68.3 MB, native heap 76.4 -> 68.2 MB. Fling jank median 3.59% -> 3.18%.
- Card models are cached by metadata identity (WeakMap keyed by metadata, then serverUrl) and phone cards / list render callbacks are memoized; `flattenPages` is cached by the pages array identity.
- The SRT parser is a single index scan: 0.82 -> 0.27 ms for a 1,000-cue track (3.00x), with a 2,000-document fuzz corpus proving cue parity.
- The remote-control screen treats realtime as the source and keeps a 30 s fallback poll: 23 -> 2-3 requests/min while a TV plays.
- SDK client timeout 15 s with one retry (the probe client keeps its own): the unreachable screen appears in 33.7 s instead of 125 s against a server that accepts but never answers.
- React Native's GIF/WebP decoders are disabled (expo-image is the only renderer): release APK -852 KB.
- `expo-blur` and `expo-system-ui` are excluded from the TV build: TV APK -29 KB.
- Installing an update reuses the already-verified APK digest instead of hashing the same unchanged file twice.
- Details and the play shortcut request only what they use: `include` limits the sections and `fields` projects the metadata to the paths the screen reads. Movie details 57 KB -> 11 KB raw (15.7 -> 6.4 KB gzip, JSON.parse 52.4 -> 9.5 us on Bun), series metadata object 45 KB -> 3.8 KB (whole response 146 -> 107 KB, 104 -> 84 us). The play shortcut drops to 1 KB (movie) / 31 KB (series) raw from 57 / 146 KB.

Tried and rejected (keep them rejected):

- Transform-only scrubber (`scaleX`/`translateX` instead of `width`/`left`): ~130 frames and 4.7-13.7% janky vs ~250 frames and 0.8-2.7% for the layout version on the same playback session. Reverted.
- Splitting the AppRoot gate to mount the router under the splash before `me` resolves: cold-start TotalTime 899 vs 835 ms (+64 ms to first frame). On this hardware the network wait is shorter than the splash intro, so the overlap cannot pay off. Reverted.
- Phone details hero-first mount split (the kept TV pattern): janky median 29.3% vs 26.7%, p99 105 vs 117 ms. No confirmed win. Reverted.
- `decodeFormat="rgb"` on TV cards: unconfirmed and a banding risk. Reverted.
- Clearing expo-image's memory cache on background: background PSS 177.2 vs 180.2 MB, inside the sample spread (Glide already trims on background). Reverted.
- Phone search-result virtualization (FlashList over rows of three cards): settled PSS with 160 results scrolled to the end 269.5 MB (old) vs 271.5 MB (new), graphics identical at ~80.5 MB because the image cache dominates; load+scroll jank median 5.50% vs 6.82% (old max 6.06 < new min 6.30). No memory win and a jank regression. Reverted.

TV note: after dexopt settles, the current TV build is within noise of the previous one at home (153.4 vs 154.8 MB median PSS, 5 samples per side). TV-specific gains are below what the TV's noise floor can resolve - do not trust single-run TV numbers.

## TV re-baseline (Android 14 unit, MiTV-AFMU0)

Device: MiTV-AFMU0, Android 14, armeabi-v7a, 2 GB RAM, 1280x720 at density 320. Release build `app.reelvault.tv` carrying this session's `inlineRequires` and embedded fonts, local server through `adb reverse tcp:3030 tcp:3030`.

| scenario                         | result (6 runs)                                 |
| -------------------------------- | ----------------------------------------------- |
| startup, `am start -W` TotalTime | median 657 ms (first run after install 1018 ms) |
| D-pad focus jank, home           | median 20.7% (20.3-21.7%)                       |
| details open from the hero, jank | median 51.2% (34.5-66.7%)                       |

Framestats summary of the details open (21 frames): p50 42 ms, p90 113 ms, GPU p50 12 ms / p90 14 ms, slow UI thread in 9 frames, slow draw commands in 8. Both the UI thread and the fill rate sit near the 16.6 ms budget, and the image widths already match the 1280-wide screen (backdrop 1280, episode 560, cast 240), so there is no over-fetch to trim; the remaining cost is the full-screen image plus two gradients and the mount of the sections, which the earlier hero-first split already addressed.

## December 2026: Kotlin offload audit (phone + TV)

The question was how much JS/TS work could move to Kotlin, in the style of the local Expo modules. The audit (three parallel read-only passes over the code, the modules and the docs) answered it mostly in the negative:

- **Animations: nothing left to move.** Continuous animations already run off the JS thread - Reanimated 4 worklets on the UI runtime, RN `Animated` with the native driver (TV focus ring and scale, press feedback, skeleton), gesture handler, and native screen transitions. What stays in JS is event-rate work (the 0.5 s playback clock with leaf-only renders, D-pad focus commits, the 6/10 s hero timers), not per-frame work.
- **One heavy synchronous native call existed: the decoder probe.** It was a synchronous Expo `Function`, measured on the MiTV at 35 ms (video), 6 ms (audio) and 0 ms (HDR). It is now an `AsyncFunction` in Kotlin and Swift, with the JS capability chain awaiting it; logcat shows the probe on the module queue thread instead of the JS thread, and the capability lists are unchanged.
- **No startup regression on TV:** six cold starts with the changes gave 635-668 ms (median ~645) against the 657 ms baseline - inside the TV noise band.
- **Small JS wins landed alongside:** one `Intl.NumberFormat` per locale, `padToColumns` returns the input without copying when no padding is needed, and the phone home rails are memoized.
- **Not worth moving:** the SRT parse and cue lookup (already 0.27 ms per 1000 cues), the subtitle overlay, card models, sorts and flattening, the playback clock, realtime JSON, the cookie jar and the discovery reply parsing. The bridge crossing costs more than the work, and shared logic would fork away from its iOS fallback.
- **Remaining lever, not adopted:** replacing many React elements with few native views on TV (card, focusable control, details hero). Each is an M/L prototype with visual-parity risk and needs its own A/B, so none is in the tree.

The modules' own pattern (an Expo Kotlin module for work JS cannot do - codec probing, UDP discovery, D-pad focus rules) is the right one; general compute and animation stay in JS/Reanimated.

## References

- Expo performance and startup: <https://docs.expo.dev/guides/performance/>, <https://expo.dev/articles/app-performance-and-reliability/app-startup-time>, <https://docs.expo.dev/eas/observe/reference/metrics>
- Expo lag best practices: <https://expo.dev/blog/best-practices-for-reducing-lag-in-expo-apps>
- React Compiler: <https://docs.expo.dev/guides/react-compiler>, <https://react.dev/learn/react-compiler>
- React Native performance: <https://reactnative.dev/docs/performance>, <https://reactnative.dev/docs/profiling>, <https://reactnative.dev/docs/profile-hermes>, <https://reactnative.dev/docs/optimizing-javascript-loading>, <https://reactnative.dev/docs/optimizing-flatlist-configuration>
- FlashList: <https://shopify.github.io/flash-list/docs/fundamentals/performance>, <https://shopify.engineering/flashlist-v2>
- expo-image: <https://docs.expo.dev/versions/latest/sdk/image>
- expo-video: <https://docs.expo.dev/versions/latest/sdk/video>
- Reanimated performance: <https://docs.swmansion.com/react-native-reanimated/docs/guides/performance>, <https://docs.swmansion.com/react-native-reanimated/docs/guides/feature-flags/>
- Expo performance blog post: <https://expo.dev/blog/best-practices-for-reducing-lag-in-expo-apps>
- Expo tree shaking: <https://docs.expo.dev/guides/tree-shaking/>
- Expo app size: <https://docs.expo.dev/distribution/app-size/>
- Expo bundle analysis: <https://docs.expo.dev/guides/analyzing-bundles/>
- Android TV memory and navigation: <https://developer.android.com/training/tv/playback/memory>, <https://developer.android.com/training/tv/get-started/navigation>, <https://developer.android.com/design/ui/tv/guides/styles/focus-system>
- Android Media3 HLS: <https://developer.android.com/media/media3/exoplayer/hls>
- Building Expo apps for TV: <https://docs.expo.dev/guides/building-for-tv>, <https://github.com/react-native-tvos/react-native-tvos>
- Focus navigation in React Native TV: <https://noriginmedia.com/focus-navigation-in-androidtv-with-react-native>
