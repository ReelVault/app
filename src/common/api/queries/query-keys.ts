export interface QueryKeys {
	me: readonly string[];
	profiles: readonly string[];
	profilePolicies: readonly string[];
	discover: readonly string[];
	discoverList: (list: string) => readonly string[];
	continueWatching: readonly string[];
	libraries: readonly string[];
	companies: readonly string[];
	companyTitles: (companyId: string) => readonly string[];
	collections: readonly string[];
	collectionsByName: (name: string) => readonly string[];
	collectionSearch: (name: string) => readonly string[];
	collection: (id: string) => readonly string[];
	collectionItems: (id: string) => readonly string[];
	playlists: readonly string[];
	playlist: (id: string) => readonly string[];
	playlistItems: (id: string) => readonly string[];
	details: (metadataId: string) => readonly string[];
	cast: (id: string) => readonly string[];
	similar: (metadataId: string) => readonly string[];
	universalSearch: (query: string) => readonly string[];
	watchlist: readonly string[];
	metadataStates: readonly string[];
	popular: readonly string[];
	subtitleContent: (subtitleId: string) => readonly string[];
	notifications: readonly string[];
	downloads: readonly string[];
	playbackSessions: readonly string[];
	nextUpRules: readonly string[];
	server: readonly string[];
	setup: readonly string[];
	announcement: readonly string[];
	permissions: readonly string[];
	navigation: readonly string[];
}

/**
 * Plain key shapes, identical for every identity: isolation between servers
 * and profiles comes from the per-identity QueryClient registry
 * (`query-client.ts`), never from the key itself.
 */
export const queryKeys: QueryKeys = {
	me: ["me"],
	profiles: ["profiles"],
	profilePolicies: ["profile-policies"],
	discover: ["discover"],
	discoverList: (list: string) => ["discover", list],
	continueWatching: ["continue-watching"],
	libraries: ["libraries"],
	companies: ["companies", "list"],
	companyTitles: (companyId: string) => ["companies", "titles", companyId],
	collections: ["collections"],
	collectionsByName: (name: string) => ["collections", "by-name", name],
	collectionSearch: (name: string) => ["collections", "search", name],
	collection: (id: string) => ["collections", id],
	collectionItems: (id: string) => ["collections", id, "items"],
	playlists: ["playlists"],
	playlist: (id: string) => ["playlists", id],
	playlistItems: (id: string) => ["playlists", id, "items"],
	details: (metadataId: string) => ["details", metadataId],
	cast: (id: string) => ["cast", id],
	similar: (metadataId: string) => ["similar", metadataId],
	universalSearch: (query: string) => ["search", "universal", query],
	watchlist: ["watchlist"],
	metadataStates: ["metadata", "states"],
	popular: ["metadata", "popular"],
	subtitleContent: (subtitleId: string) => ["subtitle-content", subtitleId],
	notifications: ["notifications"],
	downloads: ["downloads", "mine"],
	playbackSessions: ["playback", "mine"],
	nextUpRules: ["next-up-rules"],
	server: ["server"],
	setup: ["setup"],
	announcement: ["announcement"],
	permissions: ["me", "permissions"],
	navigation: ["me", "navigation"],
};
