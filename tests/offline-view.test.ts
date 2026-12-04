import { describe, expect, test } from "bun:test";
import { offlineBannerVisible } from "../src/features/session/offline-view";

describe("offline banner", () => {
	test("shows while the device has no connection", () => {
		expect(offlineBannerVisible({ online: false, serverUnreachable: false, savedLibrary: false })).toBe(true);
	});

	test("shows on an unreachable server when a saved library exists", () => {
		expect(offlineBannerVisible({ online: true, serverUnreachable: true, savedLibrary: true })).toBe(true);
	});

	test("stays hidden on an unreachable server with nothing saved", () => {
		expect(offlineBannerVisible({ online: true, serverUnreachable: true, savedLibrary: false })).toBe(false);
	});

	test("stays hidden on a reachable server even when a saved library exists", () => {
		expect(offlineBannerVisible({ online: true, serverUnreachable: false, savedLibrary: true })).toBe(false);
	});
});
