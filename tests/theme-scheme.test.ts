import { describe, expect, test } from "bun:test";
import { resolveMirroredPreference, resolveScheme, resolveThemeMirrorUpdate } from "../src/common/lib/theme-scheme";

describe("resolveScheme", () => {
	test("forced scheme wins over preference and system on phones", () => {
		expect(resolveScheme({ forceScheme: "light", preference: "dark", systemScheme: "dark", isTv: false })).toBe("light");
	});

	test("explicit preference wins over system on phones", () => {
		expect(resolveScheme({ forceScheme: undefined, preference: "light", systemScheme: "dark", isTv: false })).toBe("light");
		expect(resolveScheme({ forceScheme: undefined, preference: "dark", systemScheme: "light", isTv: false })).toBe("dark");
	});

	test("system preference follows the device on phones", () => {
		expect(resolveScheme({ forceScheme: undefined, preference: "system", systemScheme: "light", isTv: false })).toBe("light");
		expect(resolveScheme({ forceScheme: undefined, preference: "system", systemScheme: "dark", isTv: false })).toBe("dark");
	});

	test("TV always resolves dark regardless of preference or forced scheme", () => {
		expect(resolveScheme({ forceScheme: undefined, preference: "light", systemScheme: "light", isTv: true })).toBe("dark");
		expect(resolveScheme({ forceScheme: "light", preference: "light", systemScheme: "light", isTv: true })).toBe("dark");
		expect(resolveScheme({ forceScheme: undefined, preference: "system", systemScheme: "light", isTv: true })).toBe("dark");
		expect(resolveScheme({ forceScheme: undefined, preference: "dark", systemScheme: "light", isTv: true })).toBe("dark");
	});
});

describe("resolveMirroredPreference", () => {
	test("mirror for the active profile applies", () => {
		expect(resolveMirroredPreference("light", "profile-a", "profile-a")).toBe("light");
		expect(resolveMirroredPreference("dark", "profile-a", "profile-a")).toBe("dark");
	});

	test("mirror from another profile or without a profile does not apply", () => {
		expect(resolveMirroredPreference("light", "profile-a", "profile-b")).toBe("system");
		expect(resolveMirroredPreference("light", "profile-a", undefined)).toBe("system");
		expect(resolveMirroredPreference("light", undefined, "profile-a")).toBe("system");
	});
});

describe("resolveThemeMirrorUpdate", () => {
	const storedPreference = "dark" as const;
	const stored = { storedProfileId: "profile-a" };

	test("cold start with identity from stored cookies keeps the mirror until the profile derives", () => {
		expect(
			resolveThemeMirrorUpdate({
				sessionActive: true,
				activeProfileId: undefined,
				storedCookieProfileId: "profile-a",
				...stored,
				serverPreference: undefined,
			}),
		).toBeUndefined();
		expect(resolveMirroredPreference(storedPreference, stored.storedProfileId, "profile-a")).toBe("dark");
	});

	test("a stored mirror from another profile cookie is cleared before derivation", () => {
		expect(
			resolveThemeMirrorUpdate({
				sessionActive: true,
				activeProfileId: undefined,
				storedCookieProfileId: "profile-b",
				...stored,
				serverPreference: undefined,
			}),
		).toEqual({ preference: "system", profileId: undefined });
	});

	test("an ended session clears the mirror and a resolved server preference replaces it", () => {
		expect(
			resolveThemeMirrorUpdate({
				sessionActive: false,
				activeProfileId: "profile-a",
				storedCookieProfileId: "profile-a",
				...stored,
				serverPreference: "light",
			}),
		).toEqual({ preference: "system", profileId: undefined });
		expect(
			resolveThemeMirrorUpdate({
				sessionActive: true,
				activeProfileId: "profile-a",
				storedCookieProfileId: "profile-a",
				...stored,
				serverPreference: "light",
			}),
		).toEqual({ preference: "light", profileId: "profile-a" });
	});

	test("a derived profile that differs from the stored mirror clears it", () => {
		expect(
			resolveThemeMirrorUpdate({
				sessionActive: true,
				activeProfileId: "profile-b",
				storedCookieProfileId: "profile-b",
				...stored,
				serverPreference: undefined,
			}),
		).toEqual({ preference: "system", profileId: undefined });
		expect(
			resolveThemeMirrorUpdate({
				sessionActive: true,
				activeProfileId: "profile-a",
				storedCookieProfileId: "profile-a",
				...stored,
				serverPreference: undefined,
			}),
		).toBeUndefined();
	});
});
