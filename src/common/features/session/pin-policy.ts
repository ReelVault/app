import { ProfilePinSchema, SwitchProfileSchema } from "@reelvault/sdk/common";

export const PIN_MAX_LENGTH = ProfilePinSchema.maxLength ?? 8;
const PIN_MIN_LENGTH = ProfilePinSchema.minLength ?? 4;
const UNLOCK_PIN_SCHEMA = SwitchProfileSchema.properties.pin;
export const UNLOCK_PIN_MAX_LENGTH = UNLOCK_PIN_SCHEMA.maxLength ?? 8;
const UNLOCK_PIN_MIN_LENGTH = UNLOCK_PIN_SCHEMA.minLength ?? 4;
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
	return pin.length === 0 || (pin.length >= PIN_MIN_LENGTH && pin.length <= PIN_MAX_LENGTH);
}

export function isValidUnlockPin(pin: string): boolean {
	return pin.length >= UNLOCK_PIN_MIN_LENGTH && pin.length <= UNLOCK_PIN_MAX_LENGTH;
}
