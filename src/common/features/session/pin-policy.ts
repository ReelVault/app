import { isValidProfilePin, isValidProfileUnlockPin, PROFILE_PIN_MAX_LENGTH, PROFILE_UNLOCK_PIN_MAX_LENGTH } from "@reelvault/sdk/common";

export const PIN_MAX_LENGTH = PROFILE_PIN_MAX_LENGTH;
export const UNLOCK_PIN_MAX_LENGTH = PROFILE_UNLOCK_PIN_MAX_LENGTH;
const NON_DIGIT_REGEX = /\D/g;

export function sanitizePin(value: string): string {
	return value.replace(NON_DIGIT_REGEX, "").slice(0, PIN_MAX_LENGTH);
}

// The switch contract accepts any 4-8 character string so legacy letter PINs stay usable.
export function sanitizeUnlockPin(value: string): string {
	return value.slice(0, UNLOCK_PIN_MAX_LENGTH);
}

// Empty is valid because a PIN is optional when creating or editing a profile.
export function isValidPin(pin: string): boolean {
	return pin === "" || isValidProfilePin(pin);
}

export function isValidUnlockPin(pin: string): boolean {
	return isValidProfileUnlockPin(pin);
}
