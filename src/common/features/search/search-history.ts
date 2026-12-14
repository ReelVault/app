export const MAX_SEARCH_HISTORY = 10;
const MIN_HISTORY_QUERY_LENGTH = 2;

/** Puts `query` first, drops case-insensitive duplicates and keeps the newest `MAX_SEARCH_HISTORY`. */
export function addSearchQuery(history: readonly string[], query: string): string[] {
	const trimmed = query.trim().replaceAll(/\s+/g, " ");
	if (trimmed.length < MIN_HISTORY_QUERY_LENGTH) return [...history];
	const key = trimmed.toLowerCase();

	return [trimmed, ...history.filter((entry) => entry.toLowerCase() !== key)].slice(0, MAX_SEARCH_HISTORY);
}

export function removeSearchQuery(history: readonly string[], query: string): string[] {
	const key = query.toLowerCase();

	return history.filter((entry) => entry.toLowerCase() !== key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** v0 -> v1: drop non-string queries and non-array histories, keep the rest. */
export function migrateSearchHistoryState(persistedState: unknown): { byProfile: Record<string, string[]> } {
	if (!(isRecord(persistedState) && isRecord(persistedState.byProfile))) return { byProfile: {} };
	const byProfile: Record<string, string[]> = {};
	for (const [profileId, history] of Object.entries(persistedState.byProfile)) {
		if (!Array.isArray(history)) continue;
		byProfile[profileId] = history.filter((entry): entry is string => typeof entry === "string").slice(0, MAX_SEARCH_HISTORY);
	}
	return { byProfile };
}
