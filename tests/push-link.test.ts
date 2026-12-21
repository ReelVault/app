import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { inAppRouteFromPushLink } from "@/common/lib/notification-link";
import { pathnameForRouteKey, ROUTE_MANIFEST } from "@/common/lib/route-manifest";

const ROUTE_ROOT = join(import.meta.dir, "..", "src", "platforms", "phone", "app");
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

	test("every phone route opens from a push link exactly when the manifest marks it pushLink", () => {
		const manifest = ROUTE_MANIFEST.phone;
		const mismatched = routePaths(ROUTE_ROOT).filter((path) => {
			const key = Object.keys(manifest).find((candidate) => pathnameForRouteKey(candidate).replace(/\[([^\]]+)\]/g, "sample-id") === path);
			if (key === undefined) return inAppRouteFromPushLink(path) !== undefined;
			return (inAppRouteFromPushLink(path) === path) !== manifest[key]?.pushLink;
		});
		expect(mismatched).toEqual([]);
	});

	test("navigation filtering drops pages the server does not offer or hides", () => {
		const offered = { user: ["home", "collections", "playlists", "library"], hidden: [] };
		expect(inAppRouteFromPushLink("/home", offered)).toBe("/home");
		expect(inAppRouteFromPushLink("/collections", offered)).toBe("/collections");
		expect(inAppRouteFromPushLink("/settings", offered)).toBeUndefined();
		expect(inAppRouteFromPushLink("/history", offered)).toBeUndefined();
		expect(inAppRouteFromPushLink("/collections", { user: ["collections"], hidden: ["collections"] })).toBeUndefined();
		// Unmapped detail pages stay openable, as before.
		expect(inAppRouteFromPushLink("/details/tmdb-603", offered)).toBe("/details/tmdb-603");
		// Without navigation (loading/offline) the manifest alone decides.
		expect(inAppRouteFromPushLink("/settings", null)).toBe("/settings");
		expect(inAppRouteFromPushLink("/settings", undefined)).toBe("/settings");
	});

	test("the surface argument keeps remote phone-only", () => {
		const offered = { user: ["home", "remote"], hidden: [] };
		expect(inAppRouteFromPushLink("/remote", offered)).toBe("/remote");
		expect(inAppRouteFromPushLink("/remote", offered, "tv")).toBeUndefined();
		expect(inAppRouteFromPushLink("/home", offered, "tv")).toBe("/home");
		expect(inAppRouteFromPushLink("/admin/users", offered, "tv")).toBeUndefined();
	});

	test("navigation filtering drops downloads and remote the server does not offer", () => {
		const downloadsBlocked = { user: ["home", "remote"], hidden: ["downloads"] };
		expect(inAppRouteFromPushLink("/downloads", downloadsBlocked)).toBeUndefined();
		expect(inAppRouteFromPushLink("/downloads", downloadsBlocked, "tv")).toBeUndefined();
		expect(inAppRouteFromPushLink("/remote", downloadsBlocked)).toBe("/remote");
		const playbackBlocked = { user: ["home", "downloads"], hidden: ["remote"] };
		expect(inAppRouteFromPushLink("/downloads", playbackBlocked)).toBe("/downloads");
		expect(inAppRouteFromPushLink("/downloads", playbackBlocked, "tv")).toBe("/downloads");
		expect(inAppRouteFromPushLink("/remote", playbackBlocked)).toBeUndefined();
		// A server that simply does not offer remote keeps it closed on the phone too.
		expect(inAppRouteFromPushLink("/remote", { user: ["home"], hidden: [] })).toBeUndefined();
		// Without navigation (loading/offline) the manifest alone decides, as before.
		expect(inAppRouteFromPushLink("/downloads", null)).toBe("/downloads");
		expect(inAppRouteFromPushLink("/remote", null)).toBe("/remote");
		expect(inAppRouteFromPushLink("/remote", null, "tv")).toBeUndefined();
	});

	test("ignores links that are not text", () => {
		expect(inAppRouteFromPushLink(undefined)).toBeUndefined();
		expect(inAppRouteFromPushLink(null)).toBeUndefined();
		expect(inAppRouteFromPushLink(42)).toBeUndefined();
		expect(inAppRouteFromPushLink({ path: "/details/1" })).toBeUndefined();
	});
});
