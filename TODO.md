# TODO

## Remote control: WebSocket progress instead of polling

The web player now sends a heartbeat right after pause/play/remote seek (`sendHeartbeat` in `website/.../use-player-controller.hook.ts`), so the remote sees the new state within about a second. The app still polls `playbackSessions.listMine` every 2.5 s plus one follow-up refresh 1 s after each command.

- Send `{ type: "subscribe_session", sessionId }` over the realtime socket for visible sessions (`src/common/features/realtime/use-realtime.ts`) and write `playback:session:progress` straight into the query cache, then drop the polling.
