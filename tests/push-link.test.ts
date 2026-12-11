import { describe, expect, test } from "bun:test";
import { inAppRouteFromPushLink } from "@/platforms/phone/features/notifications/push/push-link";

describe("inAppRouteFromPushLink", () => {
	test("keeps the app's own routes", () => {
		expect(inAppRouteFromPushLink("/notifications")).toBe("/notifications");
		expect(inAppRouteFromPushLink("/details/tmdb-603")).toBe("/details/tmdb-603");
		expect(inAppRouteFromPushLink("/library/abc_12-3")).toBe("/library/abc_12-3");
		expect(inAppRouteFromPushLink("/person/42")).toBe("/person/42");
	});

	test("drops links that leave the app or reach routes the phone should not open from a push", () => {
		expect(inAppRouteFromPushLink("/admin")).toBeUndefined();
		expect(inAppRouteFromPushLink("/admin/users")).toBeUndefined();
		expect(inAppRouteFromPushLink("https://reelvault.example/details/1")).toBeUndefined();
		expect(inAppRouteFromPushLink("//evil.example/details/1")).toBeUndefined();
		expect(inAppRouteFromPushLink("details/1")).toBeUndefined();
		expect(inAppRouteFromPushLink("/details/1/../../admin")).toBeUndefined();
		expect(inAppRouteFromPushLink("/details/1?next=/admin")).toBeUndefined();
		expect(inAppRouteFromPushLink("/notifications/extra")).toBeUndefined();
		expect(inAppRouteFromPushLink("data:text/html,x")).toBeUndefined();
	});

	test("ignores links that are not text", () => {
		expect(inAppRouteFromPushLink(undefined)).toBeUndefined();
		expect(inAppRouteFromPushLink(null)).toBeUndefined();
		expect(inAppRouteFromPushLink(42)).toBeUndefined();
		expect(inAppRouteFromPushLink({ path: "/details/1" })).toBeUndefined();
	});
});
