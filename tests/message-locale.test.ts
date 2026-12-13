import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { pickMessageLocale } = await import("@/common/i18n/messages");

describe("pickMessageLocale", () => {
	test("prefers the system first language when supported", () => {
		expect(pickMessageLocale([{ languageCode: "pl" }, { languageCode: "en" }])).toBe("pl");
	});

	test("falls through unsupported preferences to the first supported one", () => {
		expect(pickMessageLocale([{ languageCode: "cs" }, { languageCode: "pl" }])).toBe("pl");
		expect(pickMessageLocale([{ languageCode: "zh" }, { languageCode: "en" }])).toBe("en");
	});

	test("matches on the base language subtag", () => {
		expect(pickMessageLocale([{ languageCode: "pt-BR" }])).toBe("pt");
		expect(pickMessageLocale([{ languageCode: "zh-Hans" }, { languageCode: "de-DE" }])).toBe("de");
	});

	test("falls back to English when nothing is supported or known", () => {
		expect(pickMessageLocale([])).toBe("en");
		expect(pickMessageLocale([{ languageCode: "cs" }, { languageCode: "sk" }])).toBe("en");
		expect(pickMessageLocale([{}, { languageCode: null }, { languageCode: undefined }])).toBe("en");
	});
});
