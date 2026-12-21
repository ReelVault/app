import type { RealtimeEventName } from "@reelvault/sdk/common";

import type { QueryKeys } from "@/common/api/queries/query-keys";

const METADATA_SEGMENT = "metadata";

interface EventContext {
	keys: QueryKeys;
	data: unknown;
}

type EventInvalidator = (context: EventContext) => ReadonlyArray<readonly string[]>;

function isDownloadCompletedNotification(data: unknown): boolean {
	return typeof data === "object" && data !== null && "type" in data && data.type === "download_completed";
}

/**
 * The exact cache keys each realtime event invalidates in the client bound to
 * the socket's identity. Events absent here have no app query; in particular
 * `settings:changed` is a server-settings change and must not invalidate the
 * profile's `me` subtree (history, sessions, preferences are profile data).
 */
const EVENT_INVALIDATIONS: Partial<Record<RealtimeEventName, EventInvalidator>> = {
	"notification:created": ({ keys, data }) =>
		isDownloadCompletedNotification(data) ? [keys.notifications, keys.downloads] : [keys.notifications],
	"download:updated": ({ keys }) => [keys.downloads],
	"library:scan:completed": ({ keys }) => [keys.discover, keys.libraries, [METADATA_SEGMENT]],
	"playback:session:ended": ({ keys }) => [keys.continueWatching, keys.playbackSessions],
	"playback:session:terminated": ({ keys }) => [keys.continueWatching, keys.playbackSessions],
	"playback:session:started": ({ keys }) => [keys.playbackSessions],
	"playback:session:progress": ({ keys }) => [keys.playbackSessions],
	"playback:session:seeked": ({ keys }) => [keys.playbackSessions],
	"playback:progress:updated": ({ keys }) => [["details"], keys.continueWatching, ["series-progress"]],
};

const KNOWN_EVENT_TYPES: ReadonlySet<string> = new Set(Object.keys(EVENT_INVALIDATIONS));

function isKnownEventType(type: string): type is RealtimeEventName {
	return KNOWN_EVENT_TYPES.has(type);
}

export function queryKeysForRealtimeEvent(event: { type: string; data: unknown }, keys: QueryKeys): ReadonlyArray<readonly string[]> {
	if (!isKnownEventType(event.type)) return [];
	const invalidator = EVENT_INVALIDATIONS[event.type];
	return invalidator === undefined ? [] : invalidator({ keys, data: event.data });
}
