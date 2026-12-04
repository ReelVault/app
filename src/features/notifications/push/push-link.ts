const IN_APP_ROUTE_PATTERNS: readonly RegExp[] = [
	/^\/(?:notifications|updates|downloads|watchlist|history|upcoming|libraries|insights|remote|settings|security|servers|profile|search|browse|home)$/,
	/^\/(?:details|library|collections|genres|keywords|companies|person)\/[A-Za-z0-9_-]+$/,
];

export function inAppRouteFromPushLink(link: unknown): string | undefined {
	if (typeof link !== "string") return undefined;
	return IN_APP_ROUTE_PATTERNS.some((pattern) => pattern.test(link)) ? link : undefined;
}
