import { describe, expect, test } from "bun:test";
import { categoryForNotificationType } from "@/features/notifications/device/categories";

describe("categoryForNotificationType", () => {
	test("routes library notifications to the library channel", () => {
		expect(categoryForNotificationType("new_episode")).toBe("library");
		expect(categoryForNotificationType("new_episode_digest")).toBe("library");
		expect(categoryForNotificationType("library_added")).toBe("library");
	});

	test("routes security notifications to the security channel", () => {
		expect(categoryForNotificationType("auth:session:revoked")).toBe("security");
		expect(categoryForNotificationType("security_alert")).toBe("security");
	});

	test("leaves updates and server alerts on the system channel", () => {
		expect(categoryForNotificationType("update_available")).toBe("system");
		expect(categoryForNotificationType("worker_failed")).toBe("system");
		expect(categoryForNotificationType("plugin.custom")).toBe("system");
	});
});
