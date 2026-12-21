import {
	DOWNLOAD_STATUSES,
	type DownloadsListResponse,
	REALTIME_SCHEMA_VERSION,
	type RealtimeEnvelope,
	type RealtimeEventMap,
	type RealtimeResyncFrame,
} from "@reelvault/sdk/common";
import type { InfiniteData } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";

import { normalizeIdentity } from "@/common/api/identity";
import { getQueryClientForIdentity } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { clientForServerId, reelvault, sessionController } from "@/common/api/runtime";
import { applyDownloadProgressToPages } from "@/common/features/downloads/download-logic";
import { deviceNotificationBridge } from "@/common/features/notifications/device-bridge";
import {
	advanceHeartbeat,
	type HeartbeatState,
	isPongFrame,
	nextHeartbeatDelayMs,
	receivePong,
	startHeartbeat,
} from "@/common/features/realtime/heartbeat";
import {
	dispatchPlaybackCommandEvent,
	isPlaybackCommandEvent,
	replayPlaybackSessionSubscriptions,
	setPlaybackSessionTransport,
} from "@/common/features/realtime/playback-session-commands";
import { queryKeysForRealtimeEvent } from "@/common/features/realtime/realtime-invalidations";
import { initialReconnectState, reconnectClosed, reconnectOpened, type ReconnectState } from "@/common/features/realtime/reconnect";
import { createHeaderWebSocket, type RnWebSocket } from "@/common/features/realtime/socket";
import { useSessionStore } from "@/common/features/session/session-store";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";

const AUTH_CLOSE_CODES = new Set([4001, 4401, 4403]);

function isResyncFrame(value: unknown): value is RealtimeResyncFrame {
	return (
		typeof value === "object" &&
		value !== null &&
		"version" in value &&
		value.version === REALTIME_SCHEMA_VERSION &&
		"type" in value &&
		(value.type === "resync.complete" || value.type === "resync.reset") &&
		"seq" in value &&
		typeof value.seq === "number"
	);
}

function isRealtimeEnvelope(value: unknown): value is RealtimeEnvelope {
	return (
		typeof value === "object" &&
		value !== null &&
		"version" in value &&
		value.version === REALTIME_SCHEMA_VERSION &&
		"type" in value &&
		typeof value.type === "string" &&
		"seq" in value &&
		typeof value.seq === "number" &&
		"timestamp" in value &&
		typeof value.timestamp === "string" &&
		"data" in value
	);
}

const DOWNLOAD_STATUS_SET: ReadonlySet<string> = new Set(DOWNLOAD_STATUSES);

function isDownloadProgressEvent(data: unknown): data is RealtimeEventMap["download:progress"] {
	return (
		typeof data === "object" &&
		data !== null &&
		"jobId" in data &&
		typeof data.jobId === "string" &&
		"percent" in data &&
		typeof data.percent === "number" &&
		"state" in data &&
		typeof data.state === "string" &&
		DOWNLOAD_STATUS_SET.has(data.state)
	);
}

export function useRealtime(): void {
	const status = useSessionStore((state) => state.status);
	const profileId = useSessionStore((state) => state.activeProfile?.id);
	const serverId = useSessionStore((state) => state.serverId);

	useEffect(() => {
		if (status !== "ready") return noop;

		// Bound for the socket's lifetime: invalidations and socket URL stay
		// with this identity even if a switch tears the effect down right after.
		const identity = normalizeIdentity({ serverId, profileId });
		const client = getQueryClientForIdentity(identity);
		const keys = queryKeys;

		let socket: RnWebSocket | null = null;
		let heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
		let heartbeat: HeartbeatState | undefined;
		let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
		let reconnectState: ReconnectState = initialReconnectState;
		let disposed = false;
		let lastSeq: number | undefined;

		function clearTimers(): void {
			if (heartbeatTimer !== null) clearTimeout(heartbeatTimer);
			if (reconnectTimer !== null) clearTimeout(reconnectTimer);
			heartbeatTimer = null;
			reconnectTimer = null;
			heartbeat = undefined;
		}

		function detachSocket(target: RnWebSocket): void {
			target.removeEventListener("open", handleOpen);
			target.removeEventListener("message", handleMessage);
			target.removeEventListener("close", handleClose);
			target.removeEventListener("error", handleError);
		}

		function handleOpen(): void {
			reconnectState = reconnectOpened(reconnectState, Date.now());
			heartbeat = startHeartbeat(Date.now());
			if (socket !== null) {
				const openSocket = socket;
				setPlaybackSessionTransport((frame) => {
					if (openSocket.readyState === openSocket.OPEN) openSocket.send(frame);
				});
				replayPlaybackSessionSubscriptions();
			}
			scheduleHeartbeat();
		}

		function scheduleHeartbeat(): void {
			if (heartbeat === undefined) return;
			if (heartbeatTimer !== null) clearTimeout(heartbeatTimer);
			heartbeatTimer = setTimeout(runHeartbeat, nextHeartbeatDelayMs(heartbeat, Date.now()));
		}

		function runHeartbeat(): void {
			if (heartbeat === undefined) return;
			const advance = advanceHeartbeat(heartbeat, Date.now());
			heartbeat = advance.state;
			if (advance.step === "ping") socket?.send(JSON.stringify({ type: "ping" }));
			if (advance.step === "stale") {
				dropStaleSocket();
			} else {
				scheduleHeartbeat();
			}
		}

		function handlePong(): void {
			heartbeat = receivePong(Date.now());
		}

		function dropStaleSocket(): void {
			const stale = socket;
			socket = null;
			setPlaybackSessionTransport(null);
			clearTimers();
			if (stale !== null) {
				detachSocket(stale);
				stale.close();
			}
			scheduleReconnect();
		}

		function handleSessionRevoked(): void {
			useSessionStore.getState().revokeSession("anonymous");
		}

		function handleResync(frame: RealtimeResyncFrame): void {
			lastSeq = frame.seq;
			if (frame.type === "resync.reset") detach(client.invalidateQueries());
		}

		function handleEvent(event: RealtimeEnvelope): void {
			lastSeq = event.seq;
			if (event.type === "auth:session:revoked") {
				handleSessionRevoked();
				return;
			}
			const data = event.data;
			if (event.type === "download:progress" && isDownloadProgressEvent(data)) {
				client.setQueryData(keys.downloads, (cached: InfiniteData<DownloadsListResponse, number> | undefined) =>
					applyDownloadProgressToPages(cached, data),
				);
			}
			if (event.type === "playback:command" && isPlaybackCommandEvent(data)) {
				dispatchPlaybackCommandEvent(data);
			}
			for (const key of queryKeysForRealtimeEvent({ type: event.type, data: event.data }, keys)) {
				detach(client.invalidateQueries({ queryKey: [...key] }));
			}
			if (!isTvBuild && event.type === "notification:created" && AppState.currentState !== "active") {
				detach(deviceNotificationBridge().handleServerNotification(event.data));
			}
		}

		function handleMessage(event: { data: unknown }): void {
			if (typeof event.data !== "string") return;
			let parsed: unknown;
			try {
				parsed = JSON.parse(event.data);
			} catch {
				return;
			}
			if (isPongFrame(parsed)) {
				handlePong();
			} else if (isResyncFrame(parsed)) {
				handleResync(parsed);
			} else if (isRealtimeEnvelope(parsed)) {
				handleEvent(parsed);
			}
		}

		function handleClose(event: { code: number }): void {
			clearTimers();
			setPlaybackSessionTransport(null);
			socket = null;
			if (AUTH_CLOSE_CODES.has(event.code)) {
				handleSessionRevoked();
				return;
			}
			scheduleReconnect();
		}

		function handleError(): void {
			socket?.close();
		}

		function scheduleReconnect(): void {
			if (disposed) return;
			const closed = reconnectClosed(reconnectState, Date.now());
			reconnectState = closed.state;
			reconnectTimer = setTimeout(connect, closed.delayMs);
		}

		function connect(): void {
			if (disposed) return;
			const boundClient = identity.serverId.length > 0 ? clientForServerId(identity.serverId) : undefined;
			const url = (boundClient ?? reelvault).events.getWebSocketUrl({ profileId, since: lastSeq });
			const cookie =
				identity.serverId.length > 0 ? sessionController.cookieHeaderForServer(identity.serverId) : sessionController.getCookieHeader();
			const headers: Record<string, string> = cookie ? { Cookie: cookie } : {};
			socket = createHeaderWebSocket(url, headers);
			socket.addEventListener("open", handleOpen);
			socket.addEventListener("message", handleMessage);
			socket.addEventListener("close", handleClose);
			socket.addEventListener("error", handleError);
		}

		connect();

		return () => {
			disposed = true;
			clearTimers();
			setPlaybackSessionTransport(null);
			if (socket !== null) {
				detachSocket(socket);
				socket.close();
			}
			socket = null;
		};
	}, [status, profileId, serverId]);
}
