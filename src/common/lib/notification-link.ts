// Server-supplied notification links may only open these in-app routes.
const IN_APP_ROUTE_PATTERNS: readonly RegExp[] = [
	/^\/(?:notifications|updates|downloads|watchlist|history|upcoming|libraries|insights|remote|settings|security|servers|profile|search|browse|home|playlists|collections|genres|companies)$/,
	/^\/(?:details|library|collections|genres|companies|person|playlists)\/[A-Za-z0-9_-]+$/,
];

export function inAppRouteFromPushLink(link: unknown): string | undefined {
	if (typeof link !== "string") return undefined;
	if (!link.startsWith("/") || link.startsWith("//") || link.includes("\\")) return undefined;
	return IN_APP_ROUTE_PATTERNS.some((pattern) => pattern.test(link)) ? link : undefined;
}
