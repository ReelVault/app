import { describe, expect, test } from "bun:test";
import { isValidPin, sanitizePin } from "@/common/features/session/pin-policy";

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
});
