import { beforeEach, describe, expect, mock, test } from "bun:test";

const kvEntries = new Map<string, string>();

await mock.module("react-native-mmkv", () => ({
	createMMKV: () => ({
		getString: (key: string) => kvEntries.get(key),
		set: (key: string, value: string) => {
			kvEntries.set(key, value);
		},
		remove: (key: string) => {
			kvEntries.delete(key);
		},
		getAllKeys: () => [...kvEntries.keys()],
	}),
}));

const { resolveMirroredPreference, resolveScheme, resolveThemeMirrorUpdate, syncThemePreference } = await import(
	"@/common/lib/use-theme-preference"
);
const { themeStore } = await import("@/common/lib/theme-store");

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

describe("syncThemePreference", () => {
	beforeEach(() => {
		themeStore.setState({ preference: "system", profileId: undefined });
	});

	test("boot before the profile derives keeps the matching profile mirror", () => {
		themeStore.getState().setPreference("dark", "profile-a");
		syncThemePreference({ sessionActive: true, activeProfileId: undefined, cookieProfileId: "profile-a", serverPreference: undefined });
		expect(themeStore.getState().preference).toBe("dark");
		expect(themeStore.getState().profileId).toBe("profile-a");
		expect(resolveMirroredPreference(themeStore.getState().preference, themeStore.getState().profileId, "profile-a")).toBe("dark");
	});

	test("a mismatch with the cookie profile clears the mirror before derivation", () => {
		themeStore.getState().setPreference("dark", "profile-a");
		syncThemePreference({ sessionActive: true, activeProfileId: undefined, cookieProfileId: "profile-b", serverPreference: undefined });
		expect(themeStore.getState()).toMatchObject({ preference: "system", profileId: undefined });
	});

	test("the server preference replaces the stored mirror for the active profile", () => {
		themeStore.getState().setPreference("dark", "profile-a");
		syncThemePreference({ sessionActive: true, activeProfileId: "profile-a", cookieProfileId: "profile-a", serverPreference: "light" });
		expect(themeStore.getState()).toMatchObject({ preference: "light", profileId: "profile-a" });
	});

	test("logout clears the stored mirror", () => {
		themeStore.getState().setPreference("dark", "profile-a");
		syncThemePreference({ sessionActive: false, activeProfileId: undefined, cookieProfileId: undefined, serverPreference: undefined });
		expect(themeStore.getState()).toMatchObject({ preference: "system", profileId: undefined });
	});

	test("an expired session clears the stored mirror", () => {
		themeStore.getState().setPreference("light", "profile-a");
		syncThemePreference({ sessionActive: false, activeProfileId: "profile-a", cookieProfileId: "profile-a", serverPreference: "light" });
		expect(themeStore.getState()).toMatchObject({ preference: "system", profileId: undefined });
	});

	test("a profile switch never leaks the previous profile theme", () => {
		themeStore.getState().setPreference("dark", "profile-a");
		syncThemePreference({ sessionActive: true, activeProfileId: "profile-b", cookieProfileId: "profile-b", serverPreference: undefined });
		expect(themeStore.getState()).toMatchObject({ preference: "system", profileId: undefined });
		expect(resolveMirroredPreference(themeStore.getState().preference, themeStore.getState().profileId, "profile-b")).toBe("system");
		// Once the new profile's server preference resolves, it becomes the mirror.
		syncThemePreference({ sessionActive: true, activeProfileId: "profile-b", cookieProfileId: "profile-b", serverPreference: "light" });
		expect(themeStore.getState()).toMatchObject({ preference: "light", profileId: "profile-b" });
	});
});
