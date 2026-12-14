import { describe, expect, test } from "bun:test";
import { deriveScreen, deriveStatus, type SessionFacts } from "@/common/features/session/session-facts";
import {
	canAccessProtectedRoutes,
	hrefWithReturnTo,
	pathnameForRouteKey,
	protectedScreenNames,
	routeKeyForPathname,
	routeMetaForPathname,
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
		const facts: SessionFacts = { hydrated: true, identity: "ready", availability: "offline", expiry: "valid", setupRequired: false };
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
		for (const status of ["boot", "onboarding", "setupRequired", "anonymous", "profileRequired", "sessionExpired"]) {
			expect(canAccessProtectedRoutes(status)).toBe(false);
		}
	});

	test("hrefWithReturnTo encodes the target", () => {
		expect(hrefWithReturnTo("/auth/login", undefined)).toBe("/auth/login");
		expect(hrefWithReturnTo("/auth/login", "/details/42")).toBe(`/auth/login?returnTo=${encodeURIComponent("/details/42")}`);
	});
});
