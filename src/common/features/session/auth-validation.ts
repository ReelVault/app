import { RegisterRequestSchema } from "@reelvault/sdk/common";

export const REGISTER_USERNAME_MIN_LENGTH = RegisterRequestSchema.properties.username.minLength ?? 3;
export const REGISTER_PASSWORD_MIN_LENGTH = RegisterRequestSchema.properties.password.minLength ?? 8;

// Mirrors EMAIL_PATTERN exported by sdk/common/schema-t.ts and registered as the
// server's TypeBox/Elysia "email" format, so the client never blocks or admits a
// different set of addresses than the server contract.
const EMAIL_PATTERN =
	/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

export function isValidEmail(value: string): boolean {
	return EMAIL_PATTERN.test(value.trim());
}

export interface LoginFormInput {
	totpRequired: boolean;
	totp: string;
	email: string;
	password: string;
}

export function canSubmitLogin({ totpRequired, totp, email, password }: LoginFormInput): boolean {
	if (totpRequired) return totp.trim().length > 0;
	return isValidEmail(email) && password.trim().length > 0;
}

export interface RegisterFormInput {
	username: string;
	email: string;
	password: string;
}

export function canSubmitRegister({ username, email, password }: RegisterFormInput): boolean {
	return (
		username.trim().length >= REGISTER_USERNAME_MIN_LENGTH &&
		isValidEmail(email) &&
		password.trim().length > 0 &&
		password.length >= REGISTER_PASSWORD_MIN_LENGTH
	);
}
