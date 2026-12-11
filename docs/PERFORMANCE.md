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
- The root layout waits for secure-store hydration and a `me` request before rendering the router; on a slow TV that is splash time. Do not add more work to that gate.
- Seven font files load before the first frame. TV only needs the weights it actually renders.
- Avoid heavy module-scope work; it runs before the first render and defeats lazy loading.
- Import icons per icon (`lucide-react-native/icons/...`), never from the barrel.
- Import `Platform` directly from `react-native` where platform shaking matters; re-exporting it through a helper defeats tree shaking.
- Keep ESM `import`/`export` everywhere: `require`/`module.exports` cancels tree shaking for the module. Expo SDK 54+ shakes the production bundle by default.
- `inlineRequires` is only safe together with Expo tree shaking; do not enable one without the other.
- Only expo-image renders images in this app, so React Native's own GIF/WebP decoders are dead weight in the APK; disabling them is an app-size win, not a runtime one.
- React Compiler is enabled. Keep components Rules-of-React clean and do not add reflexive `useMemo`/`useCallback`; manual memoization is only for boundaries the compiler cannot see (memoized list cells, external stores).

## Measured on the reference TV

Xiaomi MiTV-MOOR0: Android 11, 4× ARMv7, 1.8 GB RAM, 1920×1080 at density 320. These are short `dumpsys gfxinfo` samples - treat differences under ~5 points as noise.

Phone reference (Redmi Note 10, Android 13, release 0.5.0, D-pad focus): median 24 ms, p90 31 ms, 15.8% janky by the modern metric (83% legacy), PSS 270 MB. The phone is not the bottleneck; the TV is.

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

## December 2026 pass: Android 10 TV box (armeabi-v7a, 2 GB)

Device: "CANAL PLUS BOX", Android 10, 32-bit ARMv7, 4 cores, 1920x1080 at density 320. Release build with a throwaway key as `app.reelvault.tv.perf`, local dev server through `adb reverse tcp:3030 tcp:3030` (the host firewall blocks the TV). Startup was timed with temporary `performance.now()` marks (removed).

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

- Phone-only modules (listed in `plugins/tv-excluded-modules.js`) are excluded from Gradle autolinking by `plugins/with-tv-autolinking-exclude.ts` and replaced by `plugins/inert-module-stub.js` in Metro when `EXPO_TV=1`. APK 32.6 MB to 26.5 MB, process start to JS 1400 ms to 1275 ms (7 runs each, alternated, after warm-up). The app JS graph itself was already lean: no phone route (`src/platforms/phone/app`) is in the TV bundle; `expo-router` (1.3 MB source), `react-native` (2.2 MB) and Reanimated (0.8 MB) dominate. All seven locale files (183 KB) are still evaluated at start.
- ART compile filter: the app is installed as `speed-profile` (React Native ships its own baseline profile). Process start to JS: `verify` 1050 ms, current `speed-profile` 1017 ms, full `speed` 886 ms. An app-specific Baseline Profile can therefore win at most ~130 ms; the device profile dump is R8-obfuscated and would have to be mapped back and regenerated for every release, so it was not pursued.
- `react-native-tvos@0.88.1-0` as the `react-native` dependency: builds and runs, but process start to JS went from ~1265 ms to ~1700 ms (the phase between "JSI interop installed" and "Running main" took 887 ms vs 423 ms). Reverted. It would only be worth revisiting for `TVFocusGuideView` / native preferred-focus APIs, not for speed.
- Removing the details backdrop image changed nothing (worst cold-open frame still 150-200 ms), so the remaining hitch is the JS mount of the hero, actions and first two sections, not image decoding. It needs a Hermes profile to go lower.
- The ~950 ms first-open frame of the details screen did not reproduce once details are prefetched on focus; the worst cold-open frame is now ~150 ms (the single-frame mount of the hero and actions).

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
