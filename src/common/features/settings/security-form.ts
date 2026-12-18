import { ChangePasswordRequestSchema, TwoFactorConfirmRequestSchema } from "@reelvault/sdk/common";

export const PASSWORD_MIN_LENGTH = ChangePasswordRequestSchema.properties.newPassword.minLength ?? 8;
export const TOTP_CODE_LENGTH = TwoFactorConfirmRequestSchema.properties.code.minLength ?? 6;

export type PasswordChangeProblem = "current_required" | "too_short" | "mismatch";

export interface PasswordChangeInput {
	currentPassword: string;
	newPassword: string;
	confirmPassword: string;
}

export function passwordChangeProblem({
	currentPassword,
	newPassword,
	confirmPassword,
}: PasswordChangeInput): PasswordChangeProblem | undefined {
	if (currentPassword.length === 0) return "current_required";
	if (newPassword.length < PASSWORD_MIN_LENGTH) return "too_short";
	if (newPassword !== confirmPassword) return "mismatch";
	return undefined;
}

export function isTotpCodeReady(code: string): boolean {
	return code.trim().length >= TOTP_CODE_LENGTH;
}
