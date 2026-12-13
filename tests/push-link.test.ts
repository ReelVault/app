import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { inAppRouteFromPushLink } from "@/platforms/phone/features/notifications/push/push-link";

const ROUTE_ROOT = join(import.meta.dir, "..", "src", "platforms", "phone", "app");
// Routes a server notification must never open: the root, setup and connection-state
// screens, auth flows, and the player (a tap must not start playback on its own).
const NOT_PUSH_ROUTES: ReadonlySet<string> = new Set([
	"/+not-found",
	"/",
	"/connect",
	"/session-expired",
	"/server-unreachable",
	"/offline-player",
]);
const NOT_PUSH_PREFIXES: readonly string[] = ["/auth/", "/player/"];
const TSX_EXTENSION = /\.tsx$/;

function routePaths(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) return routePaths(path);
		if (!entry.name.endsWith(".tsx") || entry.name === "_layout.tsx") return [];
		const segments = relative(ROUTE_ROOT, path)
			.replace(TSX_EXTENSION, "")
			.split("/")
			.filter((segment) => segment !== "index" && !segment.startsWith("("))
			.map((segment) => (segment.startsWith("[") && segment.endsWith("]") ? "sample-id" : segment));
		return [`/${segments.join("/")}`];
	});
}

describe("inAppRouteFromPushLink", () => {
	test("keeps the app's own routes", () => {
		expect(inAppRouteFromPushLink("/notifications")).toBe("/notifications");
		expect(inAppRouteFromPushLink("/details/tmdb-603")).toBe("/details/tmdb-603");
		expect(inAppRouteFromPushLink("/library/abc_12-3")).toBe("/library/abc_12-3");
		expect(inAppRouteFromPushLink("/person/42")).toBe("/person/42");
		expect(inAppRouteFromPushLink("/playlists")).toBe("/playlists");
		expect(inAppRouteFromPushLink("/playlists/pl-1")).toBe("/playlists/pl-1");
		expect(inAppRouteFromPushLink("/collections")).toBe("/collections");
	});

	test("drops links that leave the app or reach routes the phone should not open from a push", () => {
		expect(inAppRouteFromPushLink("/admin")).toBeUndefined();
		expect(inAppRouteFromPushLink("/admin/users")).toBeUndefined();
		expect(inAppRouteFromPushLink("/auth/login")).toBeUndefined();
		expect(inAppRouteFromPushLink("/player/media-file-1")).toBeUndefined();
		expect(inAppRouteFromPushLink("/details\\1")).toBeUndefined();
		expect(inAppRouteFromPushLink("/playlists/pl-1/extra")).toBeUndefined();
		expect(inAppRouteFromPushLink("https://reelvault.example/details/1")).toBeUndefined();
		expect(inAppRouteFromPushLink("//evil.example/details/1")).toBeUndefined();
		expect(inAppRouteFromPushLink("details/1")).toBeUndefined();
		expect(inAppRouteFromPushLink("/details/1/../../admin")).toBeUndefined();
		expect(inAppRouteFromPushLink("/details/1?next=/admin")).toBeUndefined();
		expect(inAppRouteFromPushLink("/notifications/extra")).toBeUndefined();
		expect(inAppRouteFromPushLink("data:text/html,x")).toBeUndefined();
	});

	test("every phone route outside the excluded internal ones opens from a push link", () => {
		const uncovered = routePaths(ROUTE_ROOT).filter(
			(path) =>
				!(NOT_PUSH_ROUTES.has(path) || NOT_PUSH_PREFIXES.some((prefix) => path.startsWith(prefix))) &&
				inAppRouteFromPushLink(path) !== path,
		);
		expect(uncovered).toEqual([]);
	});

	test("ignores links that are not text", () => {
		expect(inAppRouteFromPushLink(undefined)).toBeUndefined();
		expect(inAppRouteFromPushLink(null)).toBeUndefined();
		expect(inAppRouteFromPushLink(42)).toBeUndefined();
		expect(inAppRouteFromPushLink({ path: "/details/1" })).toBeUndefined();
	});
});
