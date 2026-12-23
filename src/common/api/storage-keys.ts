/**
 * Registry of the session-layer persisted keys and the shared MMKV stores:
 * the SecureStore server index/jars (with their read-once legacy keys) and
 * the zustand-persist stores that outlive a feature module (theme, search
 * history, device notification settings). A rename or shape change to these
 * shared keys lands here with an explicit migrate chain.
 *
 * Feature-local keys stay with their owning module, not here:
 * `mutation-outbox.ts` (queued mutations), `offline-files.ts` /
 * `offline-index.ts` (downloaded copies and per-file resume positions),
 * `app-update/constants.ts` (dismissed update), `use-announcement.ts`
 * (dismissed announcement) and the phone push modules
 * (`expo-push-ports.ts`, `device/notifications.ts`, `push-status-store.ts`:
 * registration, pending removals, delivered ids, push status).
 */
export const STORAGE_KEYS = {
	/** SecureStore: small multi-server index ({ version, activeId, servers[] }). */
	serversIndex: "servers.index",
	/** SecureStore (legacy, read-once): the pre-split multi-server blob. */
	serversLegacyV2: "servers.v2",
	/** SecureStore (legacy, read-once): the original single-session record. */
	sessionLegacyV1: "reelvault.session.v1",
	/** MMKV (zustand persist): theme preference. */
	themePreference: "theme-preference",
	/** MMKV (zustand persist): per-profile search history. */
	searchHistory: "search-history",
	/** MMKV (zustand persist): phone device notification settings. */
	deviceNotificationSettings: "device-notification-settings",
} as const;

/**
 * SecureStore keys allow only alphanumerics, ".", "-" and "_". Server ids are URL origins
 * (`http://host:port`), so every other character (including "_") is escaped as `_<hex>_`,
 * which keeps the mapping deterministic and unambiguous.
 */
function secureStoreKeySegment(value: string): string {
	return value.replace(/[^A-Za-z0-9.-]/g, (char) => `_${char.charCodeAt(0).toString(16)}_`);
}

/** SecureStore key holding one server's cookie jar: `server.<id>.jar`. */
export function serverJarKey(serverId: string): string {
	return `server.${secureStoreKeySegment(serverId)}.jar`;
}

export const SERVERS_INDEX_VERSION = 1;
export const SERVER_JAR_VERSION = 1;
