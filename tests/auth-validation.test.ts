import { describe, expect, test } from "bun:test";
import {
	canSubmitLogin,
	canSubmitRegister,
	isValidEmail,
	REGISTER_PASSWORD_MIN_LENGTH,
	REGISTER_USERNAME_MIN_LENGTH,
} from "@/common/features/session/auth-validation";

describe("isValidEmail", () => {
	test("accepts a normal address and ignores surrounding whitespace", () => {
		expect(isValidEmail("viewer@example.com")).toBe(true);
		expect(isValidEmail("  viewer+tag@sub.example.org  ")).toBe(true);
		expect(isValidEmail("user_name@my-domain.org")).toBe(true);
	});

	test("rejects empty, malformed, dot-damaged and single-label-domain addresses like the server pattern", () => {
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
});

describe("canSubmitLogin", () => {
	test("requires a valid email and a non-empty password before the TOTP step", () => {
		expect(canSubmitLogin({ totpRequired: false, totp: "", email: "viewer@example.com", password: "secret" })).toBe(true);
		expect(canSubmitLogin({ totpRequired: false, totp: "", email: "not-an-email", password: "secret" })).toBe(false);
		expect(canSubmitLogin({ totpRequired: false, totp: "", email: "viewer@example.com", password: "   " })).toBe(false);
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

	test("accepts passwords at and above the eight-character boundary regardless of content", () => {
		expect(canSubmitRegister({ ...valid, password: "12345678" })).toBe(true);
		expect(canSubmitRegister({ ...valid, password: "123456789" })).toBe(true);
		expect(canSubmitRegister({ ...valid, password: "hasło123" })).toBe(true);
	});
});
