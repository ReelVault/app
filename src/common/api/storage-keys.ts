/**
 * Central registry of persisted keys and payload versions. Every surface that
 * writes to the secure store or MMKV takes its key and version from here, so a
 * rename or shape change lands in one place with an explicit migrate chain.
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

/** SecureStore key holding one server's cookie jar: `server.<id>.jar`. */
export function serverJarKey(serverId: string): string {
	return `server.${serverId}.jar`;
}

export const SERVERS_INDEX_VERSION = 1;
export const SERVER_JAR_VERSION = 1;
