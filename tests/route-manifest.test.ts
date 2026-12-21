import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { deriveScreen, deriveStatus, type SessionFacts } from "@/common/features/session/session-facts";
import {
	canAccessProtectedRoutes,
	firstVisiblePrimaryPathname,
	hrefWithReturnTo,
	isPageVisible,
	isPathnameVisible,
	isRouteVisible,
	isScreenVisible,
	pathnameForRouteKey,
	protectedScreenNames,
	routeKeyForPathname,
	routeMetaForPathname,
	type RouteNavigation,
	safeReturnTo,
} from "@/common/lib/route-manifest";

describe("route manifest", () => {
	test("resolves pathnames to manifest keys", () => {
		expect(routeKeyForPathname("phone", "/")).toBe("index");
		expect(routeKeyForPathname("phone", "/home")).toBe("(main)/home");
		expect(routeKeyForPathname("phone", "/profile")).toBe("(main)/profile");
		expect(routeKeyForPathname("phone", "/auth/login")).toBe("auth/login");
		expect(routeKeyForPathname("phone", "/collections")).toBe("collections/index");
		expect(routeKeyForPathname("phone", "/collections/abc-1")).toBe("collections/[id]");
		expect(routeKeyForPathname("tv", "/details/tmdb-603")).toBe("details/[id]");
		expect(routeKeyForPathname("phone", "/player/file-1")).toBe("player/[mediaFileId]");
		expect(routeKeyForPathname("phone", "/admin")).toBeUndefined();
		expect(routeKeyForPathname("phone", "/details/1/extra")).toBeUndefined();
		expect(routeKeyForPathname("phone", "/details/..")).toBeUndefined();
		expect(routeKeyForPathname("phone", "/details/1?next=/admin")).toBeUndefined();
		expect(routeKeyForPathname("phone", "details/1")).toBeUndefined();
	});

	test("chrome differs per surface for primary routes only", () => {
		expect(routeMetaForPathname("phone", "/settings")?.chrome).toBe("tabs");
		expect(routeMetaForPathname("tv", "/settings")?.chrome).toBe("rail");
		expect(routeMetaForPathname("phone", "/player/file-1")?.chrome).toBe("fullscreen");
		expect(routeMetaForPathname("tv", "/auth/login")?.chrome).toBe("fullscreen");
	});

	test("pathnameForRouteKey strips groups and index segments", () => {
		expect(pathnameForRouteKey("(main)/home")).toBe("/home");
		expect(pathnameForRouteKey("collections/index")).toBe("/collections");
		expect(pathnameForRouteKey("index")).toBe("/");
		expect(pathnameForRouteKey("auth/login")).toBe("/auth/login");
	});

	test("protected screens are the auth-required routes, grouped at (main)", () => {
		const names = protectedScreenNames("phone");
		expect(names).toContain("(main)");
		expect(names).toContain("details/[id]");
		expect(names).toContain("player/[mediaFileId]");
		expect(names).not.toContain("auth/login");
		expect(names).not.toContain("index");
		expect(names).not.toContain("servers");
		// A TV is a playback target: the remote-control screen is deliberately phone-only.
		const tvNames = protectedScreenNames("tv");
		expect(names.filter((name) => !tvNames.includes(name))).toEqual(["remote"]);
	});

	test("safeReturnTo only accepts protected in-app routes", () => {
		expect(safeReturnTo("/details/42", "phone")).toBe("/details/42");
		expect(safeReturnTo("/home", "phone")).toBe("/home");
		expect(safeReturnTo("/", "phone")).toBeUndefined();
		expect(safeReturnTo("/auth/login", "phone")).toBeUndefined();
		expect(safeReturnTo("/connect", "phone")).toBeUndefined();
		expect(safeReturnTo("//evil.example/details/1", "phone")).toBeUndefined();
		expect(safeReturnTo("/details/1?next=/admin", "phone")).toBeUndefined();
		expect(safeReturnTo(undefined, "phone")).toBeUndefined();
		expect(safeReturnTo(["/details/1"], "phone")).toBeUndefined();
	});

	test("degraded availability admits protected routes on both surfaces, so a warm cache reaches main without a redirect loop", () => {
		const facts: SessionFacts = {
			hydrated: true,
			identity: "ready",
			availability: "offline",
			expiry: "valid",
			setupRequired: false,
			denied: false,
		};
		const status = deriveStatus(facts);
		expect(status).toBe("serverUnreachable");
		// The start redirect sends a warm cache to main; the guard admitting the same
		// status on both surfaces is what keeps that from bouncing back to "/".
		expect(canAccessProtectedRoutes(status)).toBe(true);
		expect(deriveScreen(facts, true)).toBe("main");
		expect(deriveScreen(facts, false)).toBe("server-unreachable");
	});

	test("only ready and serverUnreachable admit protected routes", () => {
		expect(canAccessProtectedRoutes("ready")).toBe(true);
		expect(canAccessProtectedRoutes("serverUnreachable")).toBe(true);
		for (const status of ["boot", "onboarding", "setupRequired", "anonymous", "profileRequired", "sessionExpired", "accessDenied"]) {
			expect(canAccessProtectedRoutes(status)).toBe(false);
		}
	});

	test("the no-access screen is a public fullscreen route on both surfaces", () => {
		for (const surface of ["phone", "tv"] as const) {
			expect(routeKeyForPathname(surface, "/access-denied")).toBe("access-denied");
			expect(routeMetaForPathname(surface, "/access-denied")).toEqual({
				auth: "optional",
				chrome: "fullscreen",
				pushLink: false,
				fallback: "/",
			});
		}
	});

	test("manifest entries carry the server page ids for the pages the contract describes", () => {
		const pageIdOf = (surface: "phone" | "tv", path: string) => routeMetaForPathname(surface, path)?.pageId;
		expect(pageIdOf("phone", "/home")).toBe("home");
		expect(pageIdOf("phone", "/search")).toBe("search");
		expect(pageIdOf("phone", "/watchlist")).toBe("playlists");
		expect(pageIdOf("phone", "/profile")).toBe("my");
		expect(pageIdOf("phone", "/libraries")).toBe("library");
		expect(pageIdOf("phone", "/library/lib-1")).toBe("library");
		expect(pageIdOf("phone", "/history")).toBe("history");
		expect(pageIdOf("phone", "/collections")).toBe("collections");
		expect(pageIdOf("phone", "/collections/c-1")).toBe("collections");
		expect(pageIdOf("phone", "/playlists")).toBe("playlists");
		expect(pageIdOf("phone", "/playlists/p-1")).toBe("playlists");
		expect(pageIdOf("phone", "/player/file-1")).toBe("player");
		expect(pageIdOf("phone", "/settings")).toBe("settings");
		expect(pageIdOf("tv", "/settings")).toBe("settings");
		expect(pageIdOf("phone", "/downloads")).toBe("downloads");
		expect(pageIdOf("tv", "/downloads")).toBe("downloads");
		expect(pageIdOf("phone", "/remote")).toBe("remote");
		// Detail and other unmapped pages have no server page id; the remote screen
		// is phone-only by surface, which the TV manifest omits entirely.
		expect(pageIdOf("phone", "/details/42")).toBeUndefined();
		expect(routeKeyForPathname("tv", "/remote")).toBeUndefined();
	});

	test("hrefWithReturnTo encodes the target", () => {
		expect(hrefWithReturnTo("/auth/login", undefined)).toBe("/auth/login");
		expect(hrefWithReturnTo("/auth/login", "/details/42")).toBe(`/auth/login?returnTo=${encodeURIComponent("/details/42")}`);
	});
});

describe("server navigation filtering", () => {
	const FULL: RouteNavigation = {
		user: ["home", "library", "search", "history", "collections", "playlists", "player", "settings", "my", "downloads", "remote"],
		hidden: ["admin.dashboard"],
	};

	test("a full server navigation offers every mapped page on both surfaces", () => {
		for (const path of [
			"/home",
			"/search",
			"/watchlist",
			"/profile",
			"/libraries",
			"/history",
			"/collections",
			"/playlists",
			"/settings",
		]) {
			expect(isPathnameVisible("phone", path, FULL)).toBe(true);
			expect(isPathnameVisible("tv", path, FULL)).toBe(true);
		}
		expect(isPathnameVisible("phone", "/player/file-1", FULL)).toBe(true);
	});

	test("missing navigation falls back to manifest behavior", () => {
		expect(isRouteVisible("phone", "(main)/home", null)).toBe(true);
		expect(isRouteVisible("phone", "(main)/home", undefined)).toBe(true);
		expect(isPathnameVisible("tv", "/settings", null)).toBe(true);
		expect(isPageVisible(null, "player")).toBe(true);
		expect(firstVisiblePrimaryPathname("phone", null)).toBe("/home");
		expect(safeReturnTo("/settings", "phone", null)).toBe("/settings");
		expect(protectedScreenNames("phone", null)).toContain("settings");
	});

	test("pages absent from navigation.user are not offered, hidden entries win over user", () => {
		const nav: RouteNavigation = { user: ["home", "search", "player"], hidden: ["player", "my"] };
		expect(isPathnameVisible("phone", "/home", nav)).toBe(true);
		expect(isPathnameVisible("phone", "/libraries", nav)).toBe(false);
		expect(isPathnameVisible("phone", "/profile", nav)).toBe(false);
		// The server lists a policy-hidden page in both lists; hidden must win.
		expect(isPathnameVisible("phone", "/player/file-1", nav)).toBe(false);
		expect(isPageVisible(nav, "player")).toBe(false);
		expect(isPageVisible(nav, "search")).toBe(true);
	});

	test("admin ids never make a page visible (the app has no admin surface)", () => {
		const nav: RouteNavigation = { user: [], hidden: [] };
		// Even if a server put a user page id in the admin list, only user counts;
		// admin ids themselves have no manifest route at all.
		expect(isPageVisible(nav, "home")).toBe(false);
		expect(isPathnameVisible("phone", "/admin", FULL)).toBe(false);
		expect(isRouteVisible("phone", "admin.dashboard", FULL)).toBe(false);
	});

	test("unmapped routes stay visible under any navigation", () => {
		const empty: RouteNavigation = { user: [], hidden: [] };
		expect(isPathnameVisible("phone", "/details/42", empty)).toBe(true);
		expect(isPathnameVisible("phone", "/person/42", empty)).toBe(true);
	});

	test("downloads and remote follow the server page ids the navigation offers", () => {
		// The server lists a policy-hidden page in `hidden` and out of `user`
		// (downloads.block hides downloads, playback.block hides remote).
		const downloadsBlocked: RouteNavigation = { user: ["home", "remote"], hidden: ["downloads"] };
		expect(isPathnameVisible("phone", "/downloads", downloadsBlocked)).toBe(false);
		expect(isPathnameVisible("tv", "/downloads", downloadsBlocked)).toBe(false);
		expect(isPathnameVisible("phone", "/remote", downloadsBlocked)).toBe(true);
		const playbackBlocked: RouteNavigation = { user: ["home", "downloads"], hidden: ["remote", "player"] };
		expect(isPathnameVisible("phone", "/downloads", playbackBlocked)).toBe(true);
		expect(isPathnameVisible("phone", "/remote", playbackBlocked)).toBe(false);
		// Absent from `user` is not offered either, and guards drop the screens.
		const noRemote: RouteNavigation = { user: ["home"], hidden: [] };
		expect(isPathnameVisible("phone", "/remote", noRemote)).toBe(false);
		expect(protectedScreenNames("phone", playbackBlocked)).not.toContain("remote");
		expect(protectedScreenNames("phone", downloadsBlocked)).not.toContain("downloads");
		expect(isScreenVisible("phone", "remote", playbackBlocked)).toBe(false);
		expect(isScreenVisible("tv", "downloads", downloadsBlocked)).toBe(false);
		// Without navigation (offline or still loading) the manifest decides, as before.
		expect(isPathnameVisible("phone", "/downloads", null)).toBe(true);
		expect(isPathnameVisible("phone", "/remote", null)).toBe(true);
		expect(isPathnameVisible("tv", "/downloads", null)).toBe(true);
	});

	test("every profile-menu destination follows navigation on both surfaces, not only downloads and remote", () => {
		// The server offers only home: every mapped profile destination must read
		// as not offered, on phone and TV alike, while unmapped destinations
		// (no server page id) stay offered under any navigation.
		const homeOnly: RouteNavigation = { user: ["home"], hidden: [] };
		for (const surface of ["phone", "tv"] as const) {
			expect(isPathnameVisible(surface, "/history", homeOnly)).toBe(false);
			expect(isPathnameVisible(surface, "/collections", homeOnly)).toBe(false);
			expect(isPathnameVisible(surface, "/playlists", homeOnly)).toBe(false);
			expect(isPathnameVisible(surface, "/settings", homeOnly)).toBe(false);
			expect(isPathnameVisible(surface, "/security", homeOnly)).toBe(false);
			expect(isPathnameVisible(surface, "/downloads", homeOnly)).toBe(false);
			expect(isPathnameVisible(surface, "/notifications", homeOnly)).toBe(true);
			expect(isPathnameVisible(surface, "/companies", homeOnly)).toBe(true);
			expect(isPathnameVisible(surface, "/insights", homeOnly)).toBe(true);
			expect(isPathnameVisible(surface, "/upcoming", homeOnly)).toBe(true);
			expect(isPathnameVisible(surface, "/auth/quick-connect-scan", homeOnly)).toBe(true);
			expect(isPathnameVisible(surface, "/auth/profiles", homeOnly)).toBe(true);
		}
		expect(isPathnameVisible("phone", "/remote", homeOnly)).toBe(false);

		const offered: RouteNavigation = {
			user: ["home", "history", "collections", "playlists", "settings", "downloads", "remote"],
			hidden: [],
		};
		for (const path of ["/history", "/collections", "/playlists", "/settings", "/security", "/downloads"]) {
			expect(isPathnameVisible("phone", path, offered)).toBe(true);
			expect(isPathnameVisible("tv", path, offered)).toBe(true);
		}
	});

	test("both profile screens filter every row through isPathnameVisible for their surface", () => {
		const read = (relativePath: string) => readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
		const phone = read("src/platforms/phone/screens/(main)/profile.tsx");
		const tv = read("src/platforms/tv/screens/(main)/profile.tsx");

		expect(phone).toContain('isPathnameVisible("phone",item.path,navigation)');
		expect(phone).not.toContain('path!=="/downloads"');
		expect(tv).toContain('isPathnameVisible("tv",item.path,navigation)');
		expect(tv).not.toContain('item.key!=="downloads"');
	});

	test("TV never offers remote, phone offers it only when the server does", () => {
		expect(isRouteVisible("tv", "remote", FULL)).toBe(false);
		expect(isRouteVisible("tv", "remote", null)).toBe(false);
		expect(isRouteVisible("phone", "remote", FULL)).toBe(true);
		expect(isPathnameVisible("tv", "/remote", FULL)).toBe(false);
	});

	test("protected screens drop hidden pages but keep the (main) group while any tab is offered", () => {
		const nav: RouteNavigation = { user: ["search"], hidden: ["player", "settings"] };
		const names = protectedScreenNames("phone", nav);
		expect(names).toContain("(main)");
		expect(names).not.toContain("player/[mediaFileId]");
		expect(names).not.toContain("settings");
		expect(names).not.toContain("libraries");
		expect(isScreenVisible("phone", "(main)", nav)).toBe(true);
		expect(isScreenVisible("phone", "settings", nav)).toBe(false);
		expect(isScreenVisible("tv", "remote", FULL)).toBe(false);

		const none: RouteNavigation = { user: [], hidden: [] };
		expect(protectedScreenNames("phone", none)).not.toContain("(main)");
		expect(isScreenVisible("phone", "(main)", none)).toBe(false);
	});

	test("safeReturnTo rejects targets the server does not offer", () => {
		const nav: RouteNavigation = { user: ["home"], hidden: [] };
		expect(safeReturnTo("/home", "phone", nav)).toBe("/home");
		expect(safeReturnTo("/settings", "phone", nav)).toBeUndefined();
		expect(safeReturnTo("/details/42", "phone", nav)).toBe("/details/42");
		// Without navigation the previous behavior is unchanged.
		expect(safeReturnTo("/settings", "phone")).toBe("/settings");
	});

	test("first visible primary follows manifest order over offered pages", () => {
		expect(firstVisiblePrimaryPathname("phone", { user: ["settings", "search"], hidden: [] })).toBe("/search");
		expect(firstVisiblePrimaryPathname("tv", { user: ["library"], hidden: [] })).toBe("/browse");
		// Downloads and remote are mapped now, so an empty offer falls through to
		// the first unmapped primary (insights), which stays visible under any navigation.
		expect(firstVisiblePrimaryPathname("phone", { user: [], hidden: [] })).toBe("/insights");
		expect(firstVisiblePrimaryPathname("phone", { user: ["home"], hidden: ["home"] })).toBe("/insights");
	});
});
