# TODO

## Remote control: write playback progress straight to the cache

Realtime is already the primary source: `playback:session:started/progress/seeked` events invalidate the `playbackSessions` query (`src/common/features/realtime/use-realtime.ts`), and the web player sends a heartbeat right after pause/play/remote seek, so the remote sees the new state within about a second. The app's own polling is only a 30 s safety net when the socket is down (`FALLBACK_POLL_MS` in `src/platforms/phone/features/remote/use-remote.ts`), plus one follow-up refresh 1 s after each command.

- Optional refinement: write `playback:session:progress` straight into the query cache instead of invalidating (one less refetch per heartbeat), and consider dropping the 30 s fallback poll once the socket-down case is covered by resync alone.
