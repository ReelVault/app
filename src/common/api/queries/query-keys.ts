import { ANONYMOUS_QUERY_IDENTITY, identityRoot, normalizeIdentity, type QueryIdentity } from "../identity";

export const IDENTITY_PREFIX_LENGTH = identityRoot(ANONYMOUS_QUERY_IDENTITY).length;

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

export function createQueryKeys(identity: { serverId?: string | undefined; profileId?: string | undefined }): QueryKeys {
	const root = identityRoot(identity);
	return {
		me: [...root, "me"],
		profiles: [...root, "profiles"],
		profilePolicies: [...root, "profile-policies"],
		discover: [...root, "discover"],
		discoverList: (list: string) => [...root, "discover", list],
		continueWatching: [...root, "continue-watching"],
		libraries: [...root, "libraries"],
		companies: [...root, "companies", "list"],
		companyTitles: (companyId: string) => [...root, "companies", "titles", companyId],
		collections: [...root, "collections"],
		collectionsByName: (name: string) => [...root, "collections", "by-name", name],
		collectionSearch: (name: string) => [...root, "collections", "search", name],
		collection: (id: string) => [...root, "collections", id],
		collectionItems: (id: string) => [...root, "collections", id, "items"],
		playlists: [...root, "playlists"],
		playlist: (id: string) => [...root, "playlists", id],
		playlistItems: (id: string) => [...root, "playlists", id, "items"],
		details: (metadataId: string) => [...root, "details", metadataId],
		cast: (id: string) => [...root, "cast", id],
		similar: (metadataId: string) => [...root, "similar", metadataId],
		universalSearch: (query: string) => [...root, "search", "universal", query],
		watchlist: [...root, "watchlist"],
		popular: [...root, "metadata", "popular"],
		subtitleContent: (subtitleId: string) => [...root, "subtitle-content", subtitleId],
		notifications: [...root, "notifications"],
		downloads: [...root, "downloads", "mine"],
		playbackSessions: [...root, "playback", "mine"],
		nextUpRules: [...root, "next-up-rules"],
		server: [...root, "server"],
		setup: [...root, "setup"],
		announcement: [...root, "announcement"],
		permissions: [...root, "me", "permissions"],
		navigation: [...root, "me", "navigation"],
	};
}

let identityProvider: () => QueryIdentity = () => ANONYMOUS_QUERY_IDENTITY;

/** The session store registers the live identity; tests and pre-session code keep the anonymous one. */
export function setQueryIdentityProvider(provider: (() => QueryIdentity) | undefined): void {
	identityProvider = provider ?? (() => ANONYMOUS_QUERY_IDENTITY);
}

function currentQueryIdentity(): QueryIdentity {
	return normalizeIdentity(identityProvider());
}

function scopedKeys(): QueryKeys {
	return createQueryKeys(currentQueryIdentity());
}

/**
 * Key factory for the identity active when a key is read. Call sites keep the
 * pre-identity shape; the root carries the server and profile so two
 * identities can never share an entry even inside one cache.
 */
export const queryKeys: QueryKeys = {
	get me(): readonly string[] {
		return scopedKeys().me;
	},
	get profiles(): readonly string[] {
		return scopedKeys().profiles;
	},
	get profilePolicies(): readonly string[] {
		return scopedKeys().profilePolicies;
	},
	get discover(): readonly string[] {
		return scopedKeys().discover;
	},
	discoverList: (list: string) => scopedKeys().discoverList(list),
	get continueWatching(): readonly string[] {
		return scopedKeys().continueWatching;
	},
	get libraries(): readonly string[] {
		return scopedKeys().libraries;
	},
	get companies(): readonly string[] {
		return scopedKeys().companies;
	},
	companyTitles: (companyId: string) => scopedKeys().companyTitles(companyId),
	get collections(): readonly string[] {
		return scopedKeys().collections;
	},
	collectionsByName: (name: string) => scopedKeys().collectionsByName(name),
	collectionSearch: (name: string) => scopedKeys().collectionSearch(name),
	collection: (id: string) => scopedKeys().collection(id),
	collectionItems: (id: string) => scopedKeys().collectionItems(id),
	get playlists(): readonly string[] {
		return scopedKeys().playlists;
	},
	playlist: (id: string) => scopedKeys().playlist(id),
	playlistItems: (id: string) => scopedKeys().playlistItems(id),
	details: (metadataId: string) => scopedKeys().details(metadataId),
	cast: (id: string) => scopedKeys().cast(id),
	similar: (metadataId: string) => scopedKeys().similar(metadataId),
	universalSearch: (query: string) => scopedKeys().universalSearch(query),
	get watchlist(): readonly string[] {
		return scopedKeys().watchlist;
	},
	get popular(): readonly string[] {
		return scopedKeys().popular;
	},
	subtitleContent: (subtitleId: string) => scopedKeys().subtitleContent(subtitleId),
	get notifications(): readonly string[] {
		return scopedKeys().notifications;
	},
	get downloads(): readonly string[] {
		return scopedKeys().downloads;
	},
	get playbackSessions(): readonly string[] {
		return scopedKeys().playbackSessions;
	},
	get nextUpRules(): readonly string[] {
		return scopedKeys().nextUpRules;
	},
	get server(): readonly string[] {
		return scopedKeys().server;
	},
	get setup(): readonly string[] {
		return scopedKeys().setup;
	},
	get announcement(): readonly string[] {
		return scopedKeys().announcement;
	},
	get permissions(): readonly string[] {
		return scopedKeys().permissions;
	},
	get navigation(): readonly string[] {
		return scopedKeys().navigation;
	},
};
