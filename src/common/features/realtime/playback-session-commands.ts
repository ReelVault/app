import { type PlaybackCommand, PlaybackCommandTypeSchema, type RealtimeEventMap } from "@reelvault/sdk/common";

import { noop } from "@/common/lib/noop";

export type PlaybackCommandEvent = RealtimeEventMap["playback:command"];

export type PlaybackCommandListener = (event: PlaybackCommandEvent) => void;
export type PlaybackSessionFrameSender = (frame: string) => void;

const PLAYBACK_COMMAND_TYPES: ReadonlySet<string> = new Set(PlaybackCommandTypeSchema.anyOf.map((option) => option.const));

const listenersBySession = new Map<string, Set<PlaybackCommandListener>>();
let sessionFrameSender: PlaybackSessionFrameSender | null = null;

function subscribeFrame(sessionId: string): string {
	return JSON.stringify({ type: "subscribe_session", sessionId });
}

function unsubscribeFrame(sessionId: string): string {
	return JSON.stringify({ type: "unsubscribe_session", sessionId });
}

function sendSessionFrame(frame: string): void {
	try {
		sessionFrameSender?.(frame);
	} catch (error: unknown) {
		console.warn("Realtime playback session frame send failed", error);
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function isOptionalFiniteNumber(value: Record<string, unknown>, key: string): boolean {
	if (!(key in value) || value[key] === undefined) return true;
	return isFiniteNumber(value[key]);
}

function isPlaybackCommand(value: unknown): value is PlaybackCommand {
	if (!isRecord(value) || typeof value.type !== "string" || !PLAYBACK_COMMAND_TYPES.has(value.type)) return false;
	return isOptionalFiniteNumber(value, "position") && isOptionalFiniteNumber(value, "relative") && isOptionalFiniteNumber(value, "volume");
}

export function isPlaybackCommandEvent(value: unknown): value is PlaybackCommandEvent {
	if (!isRecord(value) || typeof value.sessionId !== "string" || value.sessionId.length === 0) return false;
	return isPlaybackCommand(value.command);
}

/**
 * Routes the socket to the playback sessions that need remote commands and re-sends
 * `subscribe_session` after every reconnect. A null sender means the socket is down.
 */
export function setPlaybackSessionTransport(sender: PlaybackSessionFrameSender | null): void {
	sessionFrameSender = sender;
}

export function replayPlaybackSessionSubscriptions(): void {
	for (const sessionId of listenersBySession.keys()) sendSessionFrame(subscribeFrame(sessionId));
}

/**
 * Subscribes the realtime socket to one playback session and returns its command
 * listener. The socket subscription ends with the last listener removed.
 */
export function subscribePlaybackSessionCommands(sessionId: string, listener: PlaybackCommandListener): () => void {
	if (sessionId.length === 0) return noop;
	let listeners = listenersBySession.get(sessionId);
	const isNewSession = listeners === undefined;
	if (listeners === undefined) {
		listeners = new Set();
		listenersBySession.set(sessionId, listeners);
	}
	listeners.add(listener);
	if (isNewSession) sendSessionFrame(subscribeFrame(sessionId));
	return () => unsubscribePlaybackSessionCommands(sessionId, listener);
}

function unsubscribePlaybackSessionCommands(sessionId: string, listener: PlaybackCommandListener): void {
	const listeners = listenersBySession.get(sessionId);
	if (listeners === undefined || !listeners.delete(listener)) return;
	if (listeners.size > 0) return;
	listenersBySession.delete(sessionId);
	sendSessionFrame(unsubscribeFrame(sessionId));
}

export function dispatchPlaybackCommandEvent(event: PlaybackCommandEvent): void {
	const listeners = listenersBySession.get(event.sessionId);
	if (listeners === undefined) return;
	for (const listener of listeners) {
		try {
			listener(event);
		} catch (error: unknown) {
			console.warn("Realtime playback command listener failed", error);
		}
	}
}
