import { describe, expect, test } from "bun:test";
import { resolveMirroredPreference, resolveScheme } from "../src/common/lib/theme-scheme";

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
