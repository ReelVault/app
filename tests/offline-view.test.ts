import { describe, expect, test } from "bun:test";
import { offlineBannerVisible } from "@/common/features/session/offline-view";

describe("offlineBannerVisible", () => {
	test("an online LAN session shows no banner", () => {
		expect(offlineBannerVisible({ online: true, serverUnreachable: false, savedLibrary: false })).toBe(false);
	});

	test("an unreachable server with a saved library still shows the banner while online", () => {
		expect(offlineBannerVisible({ online: true, serverUnreachable: true, savedLibrary: true })).toBe(true);
	});

	test("an unreachable server without a saved library shows no banner while online", () => {
		expect(offlineBannerVisible({ online: true, serverUnreachable: true, savedLibrary: false })).toBe(false);
	});

	test("no link shows the banner regardless of the server state", () => {
		expect(offlineBannerVisible({ online: false, serverUnreachable: false, savedLibrary: false })).toBe(true);
	});
});
