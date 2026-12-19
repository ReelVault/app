import { beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const lockCalls: string[] = [];
let unlockCalls = 0;
let fail = false;
const OrientationLock = { PORTRAIT_UP: "PORTRAIT_UP" } as const;

await mock.module("react-native", () => ({
	useWindowDimensions: () => ({ height: 1024, width: 768 }),
}));

await mock.module("expo-screen-orientation", () => ({
	OrientationLock,
	lockAsync: (lock: string) => {
		if (fail) return Promise.reject(new Error("unavailable"));
		lockCalls.push(lock);
		return Promise.resolve();
	},
	unlockAsync: () => {
		if (fail) return Promise.reject(new Error("unavailable"));
		unlockCalls += 1;
		return Promise.resolve();
	},
}));

const { applyDeviceOrientationPolicy } = await import("@/platforms/phone/features/tablet-orientation");
const { isTabletWindow, responsiveColumns, TABLET_MIN_SHORTEST_SIDE } = await import("@/platforms/phone/ui/responsive");

function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

beforeEach(() => {
	lockCalls.length = 0;
	unlockCalls = 0;
	fail = false;
});

describe("tablet window detection", () => {
	test("treats 600dp shortest side and above as a tablet", () => {
		expect(TABLET_MIN_SHORTEST_SIDE).toBe(600);
		expect(isTabletWindow(600, 960)).toBe(true);
		expect(isTabletWindow(960, 600)).toBe(true);
		expect(isTabletWindow(768, 1024)).toBe(true);
		expect(isTabletWindow(599, 960)).toBe(false);
		expect(isTabletWindow(840, 390)).toBe(false);
		expect(isTabletWindow(Number.NaN, 800)).toBe(false);
	});

	test("widens grids only on tablets and keeps phone columns otherwise", () => {
		expect(responsiveColumns(390, 844, 3, 5)).toBe(3);
		expect(responsiveColumns(768, 1024, 3, 5)).toBe(5);
		expect(responsiveColumns(1024, 768, 2, 3)).toBe(3);
	});
});

describe("device orientation policy", () => {
	test("leaves tablets unlocked for landscape and locks phones to portrait", async () => {
		await applyDeviceOrientationPolicy(true);
		expect(unlockCalls).toBe(1);
		expect(lockCalls).toEqual([]);

		await applyDeviceOrientationPolicy(false);
		expect(lockCalls).toEqual([OrientationLock.PORTRAIT_UP]);
	});

	test("swallows orientation capability failures", async () => {
		fail = true;
		await expect(applyDeviceOrientationPolicy(true)).resolves.toBeUndefined();
		await expect(applyDeviceOrientationPolicy(false)).resolves.toBeUndefined();
	});
});

describe("tablet layout wiring", () => {
	test("the phone config allows rotation and the root shell applies the runtime policy", () => {
		const config = compactSource("app.config.ts");
		expect(config).toContain('orientation:isTv?"landscape":"default"');
		const layout = compactSource("src/platforms/phone/app/_layout.tsx");
		expect(layout).toContain("useDeviceOrientationPolicy()");
	});

	test("phone grids use responsive columns and remount when the column count changes", () => {
		const poster = compactSource("src/platforms/phone/ui/poster-grid.tsx");
		expect(poster).toContain("responsiveColumns(width,height,3,5)");
		expect(poster).toContain("key={`poster-grid-");
		expect(poster).toContain("numColumns={numColumns}");

		for (const [path, expected] of [
			["src/platforms/phone/screens/collections/index.tsx", "responsiveColumns(width,height,2,3)"],
			["src/platforms/phone/screens/companies/index.tsx", "responsiveColumns(width,height,2,4)"],
			["src/platforms/phone/screens/upcoming.tsx", "responsiveColumns(width,height,3,5)"],
		] as const) {
			const source = compactSource(path);
			expect(source).toContain(expected);
			expect(source).toContain("numColumns={numColumns}");
			expect(source).toContain("key={`");
		}
	});
});
