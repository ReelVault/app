import { describe, expect, test } from "bun:test";

import { resolveAnnouncementUrl, safeExternalUrl } from "@/common/lib/external-url";

const SCRIPT_URL = ["javascript", "alert(1)"].join(":");

describe("safeExternalUrl", () => {
	test("accepts plain HTTPS URLs", () => {
		expect(safeExternalUrl("https://github.com/ReelVault/app/releases/latest")).toBe("https://github.com/ReelVault/app/releases/latest");
	});

	test("refuses HTTP, non-web schemes, credentials and malformed values", () => {
		for (const value of [
			"http://github.com/ReelVault/app",
			SCRIPT_URL,
			"data:text/html,hello",
			"file:///etc/passwd",
			"//evil.example",
			"https://user:pass@github.com/ReelVault/app",
			"https://github.com/ReelVault/app\\evil",
			" https://github.com/ReelVault/app",
			"",
		]) {
			expect(safeExternalUrl(value)).toBeUndefined();
		}
	});
});

describe("resolveAnnouncementUrl", () => {
	test("keeps root-relative links on the server origin", () => {
		expect(resolveAnnouncementUrl("/admin/settings", "http://192.168.1.10:3030/")).toBe("http://192.168.1.10:3030/admin/settings");
		expect(resolveAnnouncementUrl("/status", undefined)).toBeUndefined();
	});

	test("opens only HTTPS absolute links", () => {
		expect(resolveAnnouncementUrl("https://reelvault.org/status", "https://media.example")).toBe("https://reelvault.org/status");
		expect(resolveAnnouncementUrl("http://reelvault.org/status", "https://media.example")).toBeUndefined();
		expect(resolveAnnouncementUrl(SCRIPT_URL, "https://media.example")).toBeUndefined();
	});

	test("rejects protocol-relative, backslash and control-character links", () => {
		expect(resolveAnnouncementUrl("//evil.example", "https://media.example")).toBeUndefined();
		expect(resolveAnnouncementUrl("/admin\\settings", "https://media.example")).toBeUndefined();
		expect(resolveAnnouncementUrl("/admin\nsettings", "https://media.example")).toBeUndefined();
	});
});
