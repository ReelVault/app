import { describe, expect, test } from "bun:test";

import { isTotpCodeReady, PASSWORD_MIN_LENGTH, passwordChangeProblem, TOTP_CODE_LENGTH } from "@/common/features/settings/security-form";

describe("passwordChangeProblem", () => {
	const valid = { currentPassword: "current", newPassword: "newpassword", confirmPassword: "newpassword" };

	test("the new password minimum comes from the change-password schema", () => {
		expect(PASSWORD_MIN_LENGTH).toBe(8);
		expect(passwordChangeProblem(valid)).toBeUndefined();
	});

	test("reports a missing current password before checking the new one", () => {
		expect(passwordChangeProblem({ ...valid, currentPassword: "" })).toBe("current_required");
		expect(passwordChangeProblem({ currentPassword: "", newPassword: "short", confirmPassword: "different" })).toBe("current_required");
	});

	test("reports a new password below the contract minimum", () => {
		expect(passwordChangeProblem({ ...valid, newPassword: "1234567", confirmPassword: "1234567" })).toBe("too_short");
	});

	test("accepts a new password at and above the eight-character boundary", () => {
		expect(passwordChangeProblem({ ...valid, newPassword: "12345678", confirmPassword: "12345678" })).toBeUndefined();
		expect(passwordChangeProblem({ ...valid, newPassword: "123456789", confirmPassword: "123456789" })).toBeUndefined();
		expect(passwordChangeProblem({ ...valid, newPassword: "hasło123", confirmPassword: "hasło123" })).toBeUndefined();
	});

	test("reports a confirmation mismatch", () => {
		expect(passwordChangeProblem({ ...valid, confirmPassword: "different" })).toBe("mismatch");
	});
});

describe("isTotpCodeReady", () => {
	test("requires the six-digit confirmation code length from the schema", () => {
		expect(TOTP_CODE_LENGTH).toBe(6);
		expect(isTotpCodeReady("123456")).toBe(true);
		expect(isTotpCodeReady(" 123456 ")).toBe(true);
	});

	test("rejects a code shorter than the schema minimum", () => {
		expect(isTotpCodeReady("")).toBe(false);
		expect(isTotpCodeReady("12345")).toBe(false);
		expect(isTotpCodeReady("  12345  ")).toBe(false);
	});
});
