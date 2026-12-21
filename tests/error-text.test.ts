import { describe, expect, mock, test } from "bun:test";

import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { translateActionCode, translateError, translateKnownServerError } = await import("@/common/i18n/error-text");

const CALL_URL = "http://192.168.1.10:3030/v1/profiles";
const CONNECTION_PROBLEM = "Brak połączenia z serwerem. Sprawdź sieć i spróbuj ponownie.";
const GENERIC_PROBLEM = "Coś poszło nie tak";

describe("translateError", () => {
	test("a lost connection or a timeout reads as a connection problem", () => {
		expect(translateError(new NetworkError("Network request failed", CALL_URL))).toBe(CONNECTION_PROBLEM);
		expect(translateError(new TimeoutError(CALL_URL, 8_000))).toBe(CONNECTION_PROBLEM);
	});

	test("a certificate failure explains the certificate problem instead of calling the server unreachable", () => {
		const certificate = new NetworkError(
			"Network request failed",
			"https://192.168.1.10:3030/v1/me",
			new Error("SSL peer certificate or SSH remote key was not OK"),
		);

		expect(translateError(certificate)).toBe(
			"Nie udało się zweryfikować certyfikatu HTTPS serwera. Zainstaluj i zaufaj lokalnemu centrum certyfikacji serwera lub użyj certyfikatu zaufanego przez urządzenie.",
		);
	});

	test("a known server code reads as the translated message, not the server's own text", () => {
		const duplicate = new ReelVaultError(
			409,
			"Conflict",
			{ code: "profile.name_conflict", message: "Profile with the same name already exists" },
			CALL_URL,
		);

		expect(translateError(duplicate)).toBe("Profil o tej nazwie już istnieje.");
	});

	test("a wrong authenticator or backup code reads as an invalid verification code", () => {
		const wrongTotp = new ReelVaultError(400, "Bad Request", { code: "auth.two_factor.invalid_code" }, CALL_URL);
		const wrongBackup = new ReelVaultError(400, "Bad Request", { code: "auth.two_factor.invalid_backup_code" }, CALL_URL);

		expect(translateError(wrongTotp)).toBe("Nieprawidłowy kod weryfikacji");
		expect(translateError(wrongBackup)).toBe("Nieprawidłowy kod weryfikacji");
	});

	test("a wrong current password reads as a password problem", () => {
		const wrongPassword = new ReelVaultError(401, "Unauthorized", { code: "auth.invalid_current_password" }, CALL_URL);

		expect(translateError(wrongPassword)).toBe("Hasło jest nieprawidłowe.");
	});

	test("a weak-password refusal names a common password as such and keeps other refusals generic", () => {
		const common = new ReelVaultError(400, "Bad Request", { code: "auth.weak_password", params: { reason: "common" } }, CALL_URL);
		const length = new ReelVaultError(400, "Bad Request", { code: "auth.weak_password" }, CALL_URL);
		const unknownReason = new ReelVaultError(400, "Bad Request", { code: "auth.weak_password", params: { reason: "other" } }, CALL_URL);

		expect(translateError(common)).toBe("To hasło jest zbyt popularne. Wybierz mniej typowe hasło.");
		expect(translateError(length)).toBe("Wybierz mocniejsze hasło.");
		expect(translateError(unknownReason)).toBe("Wybierz mocniejsze hasło.");
	});

	test("a server error with no known code shows the generic message, never the server's own text", () => {
		const unknown = new ReelVaultError(500, "Internal Server Error", { code: "server.boom", message: "Database exploded" }, CALL_URL);

		expect(translateError(unknown)).toBe(GENERIC_PROBLEM);
		expect(translateError(new Error("Database exploded"))).toBe(GENERIC_PROBLEM);
	});

	test("the caller's fallback replaces the generic message for an error with no known code", () => {
		expect(translateError(new Error("Database exploded"), "Nie udało się uruchomić odtwarzania")).toBe(
			"Nie udało się uruchomić odtwarzania",
		);
	});
});

describe("translateKnownServerError", () => {
	test("a wrong PIN reports the attempts left", () => {
		const wrongPin = new ReelVaultError(401, "Unauthorized", { code: "profile.pin_invalid", params: { attemptsRemaining: 2 } }, CALL_URL);

		expect(translateKnownServerError(wrongPin)).toBe("Nieprawidłowy PIN. Pozostało prób: 2");
	});

	test("a locked PIN reports when to retry, from retryAfterSeconds", () => {
		const locked = new ReelVaultError(
			429,
			"Too Many Requests",
			{ code: "profile.pin_locked", params: { retryAfterSeconds: 900 } },
			CALL_URL,
		);

		expect(translateKnownServerError(locked)).toBe("Za dużo nieprawidłowych prób PIN. Spróbuj ponownie za 900 s.");
	});

	test("a locked PIN without a retry hint still reads as locked, not generic", () => {
		const locked = new ReelVaultError(429, "Too Many Requests", { code: "profile.pin_locked" }, CALL_URL);

		expect(translateKnownServerError(locked)).toBe("Za dużo nieprawidłowych prób PIN. Spróbuj ponownie później.");
	});

	test("a profile that needs a PIN set reads as its own message", () => {
		const required = new ReelVaultError(403, "Forbidden", { code: "profile.pin_required" }, CALL_URL);

		expect(translateKnownServerError(required)).toBe(
			"Ten profil musi mieć ustawiony PIN, aby można go było otworzyć z zablokowanego profilu.",
		);
		expect(translateError(required)).toBe("Ten profil musi mieć ustawiony PIN, aby można go było otworzyć z zablokowanego profilu.");
	});

	test("a blocked account reads as blocked, not as a generic failure", () => {
		const banned = new ReelVaultError(403, "Forbidden", { code: "auth.user_banned" }, CALL_URL);

		expect(translateKnownServerError(banned)).toBe("To konto zostało zablokowane.");
		expect(translateError(banned)).toBe("To konto zostało zablokowane.");
	});

	test("a rate limit reports when to retry, from retryAfterSeconds", () => {
		const limited = new ReelVaultError(
			429,
			"Too Many Requests",
			{ code: "rate_limit.exceeded", params: { retryAfterSeconds: 12 } },
			CALL_URL,
		);

		expect(translateKnownServerError(limited)).toBe("Zbyt wiele żądań. Spróbuj ponownie za 12 s.");
	});

	test("a rate limit without a retry hint still reads as rate limited, not generic", () => {
		const limited = new ReelVaultError(429, "Too Many Requests", { code: "rate_limit.exceeded" }, CALL_URL);

		expect(translateKnownServerError(limited)).toBe("Zbyt wiele żądań. Odczekaj chwilę i spróbuj ponownie.");
	});

	test("an expired or unknown login code and a used login code read as their own messages", () => {
		const expired = new ReelVaultError(404, "Not Found", { code: "quick_connect.voucher_invalid" }, CALL_URL);
		const used = new ReelVaultError(400, "Bad Request", { code: "quick_connect.voucher_already_used" }, CALL_URL);

		expect(translateKnownServerError(expired)).toBe("Ten kod jest nieprawidłowy albo wygasł. Wygeneruj nowy kod i spróbuj ponownie.");
		expect(translateKnownServerError(used)).toBe("Ten kod został już użyty. Wygeneruj nowy kod, aby kontynuować.");
	});

	describe("translateActionCode", () => {
		test("a profile-blocked refusal reads as its own message", () => {
			expect(translateActionCode("profile.playback_blocked")).toBe("Odtwarzanie jest zablokowane dla tego profilu.");
			expect(translateActionCode("profile.downloads_blocked")).toBe("Pobieranie jest zablokowane dla tego profilu.");
		});

		test("a permission denial reads as the generic action denial", () => {
			expect(translateActionCode("permission.denied")).toBe("Ta akcja jest niedozwolona.");
		});

		test("an unknown or absent code falls back to the generic denial, never the raw code", () => {
			expect(translateActionCode("play.no_files")).toBe("Ta akcja jest niedozwolona.");
			expect(translateActionCode(undefined)).toBe("Ta akcja jest niedozwolona.");
		});
	});

	test("an error with no known server code has no translated message", () => {
		const unknown = new ReelVaultError(500, "Internal Server Error", { code: "server.boom" }, CALL_URL);

		expect(translateKnownServerError(unknown)).toBeUndefined();
	});
});
