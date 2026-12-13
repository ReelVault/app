import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { formatDecimalForLocale, formatShortDate } = await import("@/common/lib/format");
const { currentMessageLocale } = await import("@/common/i18n/messages");

describe("app-locale formatting", () => {
	test("the current message locale is the picked catalog locale", () => {
		expect(currentMessageLocale()).toBe("pl");
	});

	test("short dates use the app locale, not the device default", () => {
		const expected = new Intl.DateTimeFormat("pl").format(new Date("2026-12-13T12:00:00Z"));
		expect(formatShortDate("2026-12-13T12:00:00Z")).toBe(expected);
	});

	test("one-decimal numbers use the given locale's separator", () => {
		expect(formatDecimalForLocale(12.3, "pl")).toBe("12,3");
		expect(formatDecimalForLocale(12.3, "en")).toBe("12.3");
	});
});
