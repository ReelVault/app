import { describe, expect, test } from "bun:test";
import { resolveScheme } from "../src/common/lib/theme-scheme";

describe("resolveScheme", () => {
	test("forced scheme wins over everything", () => {
		expect(resolveScheme({ forceScheme: "light", preference: "dark", systemScheme: "dark", isTv: true })).toBe("light");
	});

	test("explicit preference wins over system and TV default", () => {
		expect(resolveScheme({ forceScheme: undefined, preference: "light", systemScheme: "dark", isTv: false })).toBe("light");
		expect(resolveScheme({ forceScheme: undefined, preference: "light", systemScheme: "dark", isTv: true })).toBe("light");
		expect(resolveScheme({ forceScheme: undefined, preference: "dark", systemScheme: "light", isTv: false })).toBe("dark");
	});

	test("system preference follows the device on phones", () => {
		expect(resolveScheme({ forceScheme: undefined, preference: "system", systemScheme: "light", isTv: false })).toBe("light");
		expect(resolveScheme({ forceScheme: undefined, preference: "system", systemScheme: "dark", isTv: false })).toBe("dark");
	});

	test("system preference defaults to dark on TV even when the device reports light", () => {
		expect(resolveScheme({ forceScheme: undefined, preference: "system", systemScheme: "light", isTv: true })).toBe("dark");
	});
});
