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

## Startup and bundle

- Keep the first route light, render cached data first, and defer network/IO that is not needed for the first frame.
- Avoid heavy module-scope work; it runs before the first render and defeats lazy loading.
- Import icons per icon (`lucide-react-native/icons/...`), never from the barrel.
- Import `Platform` directly from `react-native` where platform shaking matters; re-exporting it through a helper defeats tree shaking.
- React Compiler is enabled. Keep components Rules-of-React clean and do not add reflexive `useMemo`/`useCallback`; manual memoization is only for boundaries the compiler cannot see (memoized list cells, external stores).

## References

- Expo performance and startup: <https://docs.expo.dev/guides/performance/>, <https://expo.dev/articles/app-performance-and-reliability/app-startup-time>, <https://docs.expo.dev/eas/observe/reference/metrics>
- Expo lag best practices: <https://expo.dev/blog/best-practices-for-reducing-lag-in-expo-apps>
- React Compiler: <https://docs.expo.dev/guides/react-compiler>, <https://react.dev/learn/react-compiler>
- React Native performance: <https://reactnative.dev/docs/performance>, <https://reactnative.dev/docs/profiling>, <https://reactnative.dev/docs/profile-hermes>, <https://reactnative.dev/docs/optimizing-javascript-loading>, <https://reactnative.dev/docs/optimizing-flatlist-configuration>
- FlashList: <https://shopify.github.io/flash-list/docs/fundamentals/performance>, <https://shopify.engineering/flashlist-v2>
- expo-image: <https://docs.expo.dev/versions/latest/sdk/image>
- expo-video: <https://docs.expo.dev/versions/latest/sdk/video>
- Reanimated performance: <https://docs.swmansion.com/react-native-reanimated/docs/guides/performance>
- Android TV memory and navigation: <https://developer.android.com/training/tv/playback/memory>, <https://developer.android.com/training/tv/get-started/navigation>, <https://developer.android.com/design/ui/tv/guides/styles/focus-system>
- Android Media3 HLS: <https://developer.android.com/media/media3/exoplayer/hls>
- Building Expo apps for TV: <https://docs.expo.dev/guides/building-for-tv>, <https://github.com/react-native-tvos/react-native-tvos>
- Focus navigation in React Native TV: <https://noriginmedia.com/focus-navigation-in-androidtv-with-react-native>
