import { isValidEmail, PASSWORD_MIN_LENGTH, RegisterRequestSchema } from "@reelvault/sdk/common";

export const REGISTER_USERNAME_MIN_LENGTH = RegisterRequestSchema.properties.username.minLength ?? 3;
export const REGISTER_PASSWORD_MIN_LENGTH = PASSWORD_MIN_LENGTH;

export interface LoginFormInput {
	totpRequired: boolean;
	totp: string;
	email: string;
	password: string;
}

// The SDK validator rejects surrounding whitespace like the server does, while the
// submit hooks trim the email before sending it; validate the same trimmed value here.
export function canSubmitLogin({ totpRequired, totp, email, password }: LoginFormInput): boolean {
	if (totpRequired) return totp.trim().length > 0;
	return isValidEmail(email.trim()) && password.trim().length > 0;
}

export interface RegisterFormInput {
	username: string;
	email: string;
	password: string;
}

export function canSubmitRegister({ username, email, password }: RegisterFormInput): boolean {
	return (
		username.trim().length >= REGISTER_USERNAME_MIN_LENGTH &&
		isValidEmail(email.trim()) &&
		password.trim().length > 0 &&
		password.length >= REGISTER_PASSWORD_MIN_LENGTH
	);
}
