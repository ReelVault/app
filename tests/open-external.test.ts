import { describe, expect, mock, test } from "bun:test";

const opened: string[] = [];
const toasts: Array<{ message: string; variant: string }> = [];

const SCRIPT_URL = ["javascript", "alert(1)"].join(":");

await mock.module("expo-linking", () => ({
	openURL: (url: string) => {
		opened.push(url);
		return Promise.resolve();
	},
}));

await mock.module("react-native", () => ({
	Share: { share: () => Promise.resolve(undefined) },
}));

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
}));

await mock.module("@/common/lib/toast-store", () => ({
	showToast: (message: string, variant: string) => {
		toasts.push({ message, variant });
	},
}));

const { openExternalUrl } = await import("@/common/lib/open-external");

describe("openExternalUrl", () => {
	test("opens an HTTPS URL", async () => {
		opened.length = 0;
		toasts.length = 0;
		await openExternalUrl("https://github.com/ReelVault/app/releases/latest");
		expect(opened).toEqual(["https://github.com/ReelVault/app/releases/latest"]);
		expect(toasts).toEqual([]);
	});

	test("refuses unsafe or malformed URLs without opening them", async () => {
		opened.length = 0;
		toasts.length = 0;
		for (const url of ["http://example.test", SCRIPT_URL, "data:text/html,hello", "not a url"]) {
			await openExternalUrl(url);
		}
		expect(opened).toEqual([]);
		expect(toasts).toHaveLength(4);
		expect(toasts.every((toast) => toast.variant === "error")).toBe(true);
	});
});
