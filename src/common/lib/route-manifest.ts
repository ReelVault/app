/**
 * The single navigation-policy manifest for both surfaces, keyed by route
 * file path without extension (e.g. "details/[id]", "(main)/home").
 * The tab bar, TV rail, push-link allowlist, stack guards and the
 * architecture parity check all read this instead of keeping their own lists.
 *
 * `chrome: "fullscreen"` means no persistent chrome (tab bar / rail).
 */
export type RouteSurface = "phone" | "tv";
type RouteAuth = "required" | "optional";
type RouteChrome = "tabs" | "rail" | "fullscreen";

export interface RouteMeta {
	auth: RouteAuth;
	chrome: RouteChrome;
	pushLink: boolean;
	fallback: string;
}

type BaseRouteMeta = Omit<RouteMeta, "chrome"> & { chrome: "primary" | "fullscreen" };

const HOME = "/(main)/home";

// Route sets are identical across surfaces (parity is enforced by
// check:architecture); only the persistent chrome differs: the same
// "primary" routes show the tab bar on phone and the side rail on TV.
const BASE_MANIFEST: Readonly<Record<string, BaseRouteMeta>> = {
	_layout: { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/" },
	"(main)/_layout": { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/" },
	"+not-found": { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/" },
	index: { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/" },
	connect: { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/" },
	"auth/login": { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/" },
	"auth/profiles": { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/auth/login" },
	"auth/quick-connect": { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/auth/login" },
	"auth/quick-connect-scan": { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/auth/login" },
	"auth/register": { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/auth/login" },
	"server-unreachable": { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/" },
	"session-expired": { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/" },
	"offline-player": { auth: "optional", chrome: "fullscreen", pushLink: false, fallback: "/downloads" },
	// Reachable before sign-in (connect, session-expired and unreachable screens link here).
	servers: { auth: "optional", chrome: "primary", pushLink: true, fallback: "/" },
	"player/[mediaFileId]": { auth: "required", chrome: "fullscreen", pushLink: false, fallback: HOME },
	"(main)/home": { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	"(main)/search": { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	"(main)/watchlist": { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	"(main)/profile": { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	browse: { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	downloads: { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	history: { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	insights: { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	libraries: { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	notifications: { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	remote: { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	security: { auth: "required", chrome: "primary", pushLink: true, fallback: "/settings" },
	settings: { auth: "required", chrome: "primary", pushLink: true, fallback: "/(main)/profile" },
	upcoming: { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	updates: { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	"collections/index": { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	"collections/[id]": { auth: "required", chrome: "primary", pushLink: true, fallback: "/collections" },
	"companies/index": { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	"companies/[id]": { auth: "required", chrome: "primary", pushLink: true, fallback: "/companies" },
	"details/[id]": { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	"genres/index": { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	"genres/[id]": { auth: "required", chrome: "primary", pushLink: true, fallback: "/genres" },
	"library/[id]": { auth: "required", chrome: "primary", pushLink: true, fallback: "/libraries" },
	"person/[id]": { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	"playlists/index": { auth: "required", chrome: "primary", pushLink: true, fallback: HOME },
	"playlists/[id]": { auth: "required", chrome: "primary", pushLink: true, fallback: "/playlists" },
};

function manifestFor(surface: RouteSurface): Record<string, RouteMeta> {
	const primary: RouteChrome = surface === "phone" ? "tabs" : "rail";
	const manifest: Record<string, RouteMeta> = {};
	for (const [key, meta] of Object.entries(BASE_MANIFEST)) {
		// A TV is a playback target: the remote-control screen for another session is phone-only.
		if (surface === "tv" && key === "remote") continue;
		manifest[key] = { ...meta, chrome: meta.chrome === "primary" ? primary : "fullscreen" };
	}
	return manifest;
}

export const ROUTE_MANIFEST: Record<RouteSurface, Readonly<Record<string, RouteMeta>>> = {
	phone: manifestFor("phone"),
	tv: manifestFor("tv"),
};

const PARAM_VALUE = /^[A-Za-z0-9_-]+$/;
const PARAM_SEGMENT = /^\[[^\]]+\]$/;

function effectiveSegments(routeKey: string): string[] {
	return routeKey
		.split("/")
		.filter((segment) => !(segment.startsWith("(") && segment.endsWith(")")))
		.filter((segment, index, segments) => !(segment === "index" && index === segments.length - 1));
}

function matchesPattern(patternKey: string, pathSegments: string[]): boolean {
	const pattern = effectiveSegments(patternKey);
	if (pattern.length !== pathSegments.length) return false;
	return pattern.every((segment, index) => {
		const value = pathSegments[index];
		return PARAM_SEGMENT.test(segment) ? PARAM_VALUE.test(value) : segment === value;
	});
}

/** The manifest key (route file path) for a pathname such as "/details/42", or undefined. */
export function routeKeyForPathname(surface: RouteSurface, pathname: string): string | undefined {
	const manifest = ROUTE_MANIFEST[surface];
	const indexKey = Object.keys(manifest).find((key) => key === "index");
	if (pathname === "/") return indexKey;
	if (!pathname.startsWith("/") || pathname.includes("\\") || pathname.includes("?") || pathname.includes("#")) return undefined;
	const pathSegments = pathname.slice(1).split("/");
	if (pathSegments.some((segment) => segment.length === 0)) return undefined;
	for (const key of Object.keys(manifest)) {
		if (matchesPattern(key, pathSegments)) return key;
	}
	return undefined;
}

export function routeMetaForPathname(surface: RouteSurface, pathname: string): RouteMeta | undefined {
	const key = routeKeyForPathname(surface, pathname);
	return key === undefined ? undefined : ROUTE_MANIFEST[surface][key];
}

/** The public pathname for a manifest key, e.g. "(main)/home" -> "/home", "collections/index" -> "/collections". */
export function pathnameForRouteKey(routeKey: string): string {
	const segments = effectiveSegments(routeKey);
	return segments.length === 0 ? "/" : `/${segments.join("/")}`;
}

/** Screen names (as the root stack sees them) whose routes require an authenticated session. */
export function protectedScreenNames(surface: RouteSurface): string[] {
	const names = new Set<string>();
	for (const [key, meta] of Object.entries(ROUTE_MANIFEST[surface])) {
		if (meta.auth !== "required") continue;
		names.add(key.startsWith("(main)/") ? "(main)" : key);
	}
	return [...names];
}

/**
 * Whether protected screens may mount for a session status. Both surfaces keep
 * them mounted at "serverUnreachable": with a warm cache `deriveScreen` sends
 * the start redirect to main, and this guard must agree or the two redirects
 * loop. A cold cache resolves to the server-unreachable screen instead.
 */
export function canAccessProtectedRoutes(status: string): boolean {
	return status === "ready" || status === "serverUnreachable";
}

/** A `returnTo` target is only honoured when it points at a protected in-app route. */
export function safeReturnTo(value: unknown, surface: RouteSurface): string | undefined {
	if (typeof value !== "string" || value === "/") return undefined;
	const meta = routeMetaForPathname(surface, value);
	return meta?.auth === "required" ? value : undefined;
}

export function hrefWithReturnTo(path: string, returnTo: string | undefined): string {
	return returnTo === undefined ? path : `${path}?returnTo=${encodeURIComponent(returnTo)}`;
}
