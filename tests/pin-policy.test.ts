import { describe, expect, test } from "bun:test";

import { isValidPin, isValidUnlockPin, sanitizePin, sanitizeUnlockPin } from "@/common/features/session/pin-policy";

describe("sanitizePin", () => {
	test("removes letters and other non-digits", () => {
		expect(sanitizePin("a1b2c3")).toBe("123");
		expect(sanitizePin("12-34 56")).toBe("123456");
	});

	test("caps the length at eight digits", () => {
		expect(sanitizePin("123456789")).toBe("12345678");
		expect(sanitizePin("a1b2c3d4e5f6g7h8i9")).toBe("12345678");
	});

	test("returns empty for empty or digit-free input", () => {
		expect(sanitizePin("")).toBe("");
		expect(sanitizePin("abc")).toBe("");
	});
});

describe("isValidPin", () => {
	test("accepts an empty PIN", () => {
		expect(isValidPin("")).toBe(true);
	});

	test("accepts PINs of four to eight digits", () => {
		expect(isValidPin("1234")).toBe(true);
		expect(isValidPin("12345678")).toBe(true);
	});

	test("rejects PINs shorter than four digits", () => {
		expect(isValidPin("1")).toBe(false);
		expect(isValidPin("123")).toBe(false);
	});

	test("rejects PINs longer than eight digits", () => {
		expect(isValidPin("123456789")).toBe(false);
	});

	test("rejects letters and unicode digits", () => {
		expect(isValidPin("abcd")).toBe(false);
		expect(isValidPin("12ab")).toBe(false);
		expect(isValidPin("١٢٣٤")).toBe(false);
		expect(isValidPin("１２３４")).toBe(false);
	});
});

describe("legacy profile unlock PINs", () => {
	test("keeps letters and other characters instead of stripping them to digits", () => {
		expect(sanitizeUnlockPin("ab12")).toBe("ab12");
		expect(sanitizeUnlockPin("A1-b2")).toBe("A1-b2");
		expect(sanitizeUnlockPin("abc")).toBe("abc");
	});

	test("caps the length at eight characters and preserves the characters", () => {
		expect(sanitizeUnlockPin("legacy99")).toBe("legacy99");
		expect(sanitizeUnlockPin("abcdefghij")).toBe("abcdefgh");
	});

	test("accepts any four-to-eight-character PIN the server's switch contract accepts", () => {
		expect(isValidUnlockPin("ab12")).toBe(true);
		expect(isValidUnlockPin("1234")).toBe(true);
		expect(isValidUnlockPin("a-b_12")).toBe(true);
	});

	test("rejects unlock PINs outside the four-to-eight-character contract", () => {
		expect(isValidUnlockPin("")).toBe(false);
		expect(isValidUnlockPin("abc")).toBe(false);
		expect(isValidUnlockPin("123456789")).toBe(false);
	});

	test("accepts the length boundaries and any characters including unicode", () => {
		expect(isValidUnlockPin("abcd")).toBe(true);
		expect(isValidUnlockPin("abcdefgh")).toBe(true);
		expect(isValidUnlockPin("١٢٣٤")).toBe(true);
	});
});
