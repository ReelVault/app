import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { HYDRATION_TIMEOUT_MS, hydrationFallbackVisible, splashReady } from "@/common/features/splash/splash-timeout";

function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("hydration timeout state", () => {
	test("uses a bounded timeout", () => {
		expect(HYDRATION_TIMEOUT_MS).toBeGreaterThan(0);
		expect(Number.isFinite(HYDRATION_TIMEOUT_MS)).toBe(true);
	});

	test("splash stays until hydration or timeout, then hands over", () => {
		expect(splashReady(false, false)).toBe(false);
		expect(splashReady(true, false)).toBe(true);
		expect(splashReady(false, true)).toBe(true);
		expect(splashReady(true, true)).toBe(true);
	});

	test("the recovery screen appears only while hydration has not landed", () => {
		expect(hydrationFallbackVisible(false, false)).toBe(false);
		expect(hydrationFallbackVisible(false, true)).toBe(true);
		expect(hydrationFallbackVisible(true, true)).toBe(false);
	});

	test("the app root starts the timer, renders the fallback with retry, and releases the splash", () => {
		const source = compactSource("src/common/ui/app-root.tsx");
		expect(source).toContain("setTimeout(()=>setHydrationTimedOut(true),HYDRATION_TIMEOUT_MS)");
		expect(source).toContain("if(hydrationFallbackVisible(hydrated,hydrationTimedOut))");
		expect(source).toContain("message={t().startupTimeoutMessage()}");
		expect(source).toContain("retryHydration())");
		expect(source).toContain("<SplashHostready={splashReady(hydrated,hydrationTimedOut)}/>");
	});

	test("retrying hydration starts a fresh run instead of joining a hung one", () => {
		const source = compactSource("src/common/features/session/session-store.ts");
		expect(source).toContain("retryHydration:()=>{");
		expect(source).toContain("hydrateInFlight=undefined;returnget().hydrate();");
		expect(source).toContain("if(hydrateGeneration===generation){");
	});
});
