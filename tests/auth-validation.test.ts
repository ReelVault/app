import { describe, expect, test } from "bun:test";

import { EMAIL_PATTERN, isValidEmail } from "@reelvault/sdk/common";

import {
	canSubmitLogin,
	canSubmitRegister,
	REGISTER_PASSWORD_MIN_LENGTH,
	REGISTER_USERNAME_MIN_LENGTH,
} from "@/common/features/session/auth-validation";

describe("SDK email validator", () => {
	const samples = [
		"viewer@example.com",
		"viewer+tag@sub.example.org",
		"user_name@my-domain.org",
		"  viewer+tag@sub.example.org  ",
		" viewer@example.com",
		"viewer@example.com ",
		"",
		"   ",
		"viewer",
		"viewer@example",
		"viewer@localhost",
		"viewer@.com",
		"viewer@example..com",
		"@example.com",
		"viewer name@example.com",
		"user..name@example.com",
		".user@example.com",
		"user.@example.com",
	] as const;

	test("accepts a normal address and tagged or dashed variants", () => {
		expect(isValidEmail("viewer@example.com")).toBe(true);
		expect(isValidEmail("viewer+tag@sub.example.org")).toBe(true);
		expect(isValidEmail("user_name@my-domain.org")).toBe(true);
	});

	test("rejects empty, malformed, dot-damaged and single-label-domain addresses", () => {
		expect(isValidEmail("")).toBe(false);
		expect(isValidEmail("   ")).toBe(false);
		expect(isValidEmail("viewer")).toBe(false);
		expect(isValidEmail("viewer@example")).toBe(false);
		expect(isValidEmail("viewer@localhost")).toBe(false);
		expect(isValidEmail("viewer@.com")).toBe(false);
		expect(isValidEmail("viewer@example..com")).toBe(false);
		expect(isValidEmail("@example.com")).toBe(false);
		expect(isValidEmail("viewer name@example.com")).toBe(false);
		expect(isValidEmail("user..name@example.com")).toBe(false);
		expect(isValidEmail(".user@example.com")).toBe(false);
		expect(isValidEmail("user.@example.com")).toBe(false);
	});

	test("does not trim surrounding whitespace, matching the server contract", () => {
		expect(isValidEmail("  viewer+tag@sub.example.org  ")).toBe(false);
		expect(isValidEmail(" viewer@example.com")).toBe(false);
		expect(isValidEmail("viewer@example.com ")).toBe(false);
	});

	test("matches the SDK EMAIL_PATTERN on every boundary sample", () => {
		for (const value of samples) {
			expect(isValidEmail(value)).toBe(EMAIL_PATTERN.test(value));
		}
	});
});

describe("canSubmitLogin", () => {
	test("requires a valid email and a non-empty password before the TOTP step", () => {
		expect(canSubmitLogin({ totpRequired: false, totp: "", email: "viewer@example.com", password: "secret" })).toBe(true);
		expect(canSubmitLogin({ totpRequired: false, totp: "", email: "not-an-email", password: "secret" })).toBe(false);
		expect(canSubmitLogin({ totpRequired: false, totp: "", email: "viewer@example.com", password: "   " })).toBe(false);
	});

	test("validates the trimmed email the submit hook sends to the server", () => {
		expect(isValidEmail("  viewer+tag@sub.example.org  ")).toBe(false);
		expect(canSubmitLogin({ totpRequired: false, totp: "", email: "  viewer+tag@sub.example.org  ", password: "secret" })).toBe(true);
		expect(canSubmitLogin({ totpRequired: false, totp: "", email: "  viewer@localhost  ", password: "secret" })).toBe(false);
	});

	test("the TOTP step only needs a code", () => {
		expect(canSubmitLogin({ totpRequired: true, totp: "123456", email: "", password: "" })).toBe(true);
		expect(canSubmitLogin({ totpRequired: true, totp: "  ", email: "viewer@example.com", password: "secret" })).toBe(false);
	});
});

describe("canSubmitRegister", () => {
	const valid = { username: "viewer", email: "viewer@example.com", password: "12345678" };

	test("accepts values at the contract minimums", () => {
		expect(REGISTER_USERNAME_MIN_LENGTH).toBe(3);
		expect(REGISTER_PASSWORD_MIN_LENGTH).toBe(8);
		expect(canSubmitRegister(valid)).toBe(true);
		expect(canSubmitRegister({ ...valid, username: "abc", password: "12345678" })).toBe(true);
	});

	test("rejects a username shorter than three characters", () => {
		expect(canSubmitRegister({ ...valid, username: "ab" })).toBe(false);
		expect(canSubmitRegister({ ...valid, username: "  ab  " })).toBe(false);
	});

	test("rejects a malformed email or a short password", () => {
		expect(canSubmitRegister({ ...valid, email: "viewer@example" })).toBe(false);
		expect(canSubmitRegister({ ...valid, password: "1234567" })).toBe(false);
		expect(canSubmitRegister({ ...valid, password: "        " })).toBe(false);
	});

	test("validates the trimmed email the submit hook sends to the server", () => {
		expect(canSubmitRegister({ ...valid, email: "  viewer@example.com  " })).toBe(true);
		expect(canSubmitRegister({ ...valid, email: "  viewer@localhost  " })).toBe(false);
	});

	test("accepts passwords at and above the eight-character boundary regardless of content", () => {
		expect(canSubmitRegister({ ...valid, password: "12345678" })).toBe(true);
		expect(canSubmitRegister({ ...valid, password: "123456789" })).toBe(true);
		expect(canSubmitRegister({ ...valid, password: "hasło123" })).toBe(true);
	});
});
