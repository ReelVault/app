import { ProfilePinSchema } from "@reelvault/sdk/common";

export const PIN_MAX_LENGTH = ProfilePinSchema.maxLength ?? 8;
const PIN_MIN_LENGTH = ProfilePinSchema.minLength ?? 4;
const NON_DIGIT_REGEX = /\D/g;

export function sanitizePin(value: string): string {
	return value.replace(NON_DIGIT_REGEX, "").slice(0, PIN_MAX_LENGTH);
}

// Empty is valid because a PIN is optional when creating or editing a profile.
export function isValidPin(pin: string): boolean {
	return pin.length === 0 || (pin.length >= PIN_MIN_LENGTH && pin.length <= PIN_MAX_LENGTH);
}
