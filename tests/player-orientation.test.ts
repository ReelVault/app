import { beforeEach, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { OrientationLock as OrientationLockType } from "expo-screen-orientation";

const OrientationLock = {
	DEFAULT: "DEFAULT" as unknown as OrientationLockType,
	LANDSCAPE: "LANDSCAPE" as unknown as OrientationLockType,
	PORTRAIT_UP: "PORTRAIT_UP" as unknown as OrientationLockType,
} as const;

let currentLock: OrientationLockType = OrientationLock.DEFAULT;
let lockCalls: OrientationLockType[] = [];
let unlockCalls = 0;
let failCurrent = false;
let failLock = false;
let failRestore = false;

await mock.module("expo-screen-orientation", () => ({
	OrientationLock,
	getOrientationLockAsync: () => {
		if (failCurrent) return Promise.reject(new Error("unavailable"));
		return Promise.resolve(currentLock);
	},
	lockAsync: (lock: OrientationLockType) => {
		if (failLock && lock === OrientationLock.LANDSCAPE) return Promise.reject(new Error("unsupported"));
		if (failRestore && lock === OrientationLock.PORTRAIT_UP) return Promise.reject(new Error("unsupported"));
		lockCalls.push(lock);
		currentLock = lock;
		return Promise.resolve();
	},
	unlockAsync: () => {
		unlockCalls += 1;
		currentLock = OrientationLock.DEFAULT;
		return Promise.resolve();
	},
}));

const { currentPlayerOrientation, lockPlayerLandscape, restorePlayerOrientation } = await import(
	"@/platforms/phone/features/player/player-orientation"
);

function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

beforeEach(() => {
	currentLock = OrientationLock.PORTRAIT_UP;
	lockCalls = [];
	unlockCalls = 0;
	failCurrent = false;
	failLock = false;
	failRestore = false;
});

describe("player orientation", () => {
	test("captures the lock before playback and locks landscape", async () => {
		const previous = await currentPlayerOrientation();
		const locked = await lockPlayerLandscape();

		expect(previous).toBe(OrientationLock.PORTRAIT_UP);
		expect(locked).toBe(true);
		expect(lockCalls).toEqual([OrientationLock.LANDSCAPE]);
	});

	test("restores the captured lock instead of always forcing portrait", async () => {
		const previous = await currentPlayerOrientation();
		await lockPlayerLandscape();
		await restorePlayerOrientation(previous);

		expect(lockCalls).toEqual([OrientationLock.LANDSCAPE, OrientationLock.PORTRAIT_UP]);
		expect(unlockCalls).toBe(0);
	});

	test("restores the default policy with unlock when no explicit lock existed", async () => {
		await restorePlayerOrientation(undefined);
		expect(unlockCalls).toBe(1);
		expect(lockCalls).toEqual([]);

		await restorePlayerOrientation(OrientationLock.DEFAULT);
		expect(unlockCalls).toBe(2);
	});

	test("capability failures degrade without throwing", async () => {
		failCurrent = true;
		expect(await currentPlayerOrientation()).toBeUndefined();
		failCurrent = false;

		failLock = true;
		expect(await lockPlayerLandscape()).toBe(false);
		failLock = false;

		failRestore = true;
		await expect(restorePlayerOrientation(OrientationLock.PORTRAIT_UP)).resolves.toBeUndefined();
	});

	test("the phone player restores its captured orientation on exit", () => {
		const screen = compactSource("src/platforms/phone/screens/player/[mediaFileId].tsx");
		expect(screen).toContain("currentPlayerOrientation()");
		expect(screen).toContain("lockPlayerLandscape()");
		expect(screen).toContain("restorePlayerOrientation(previous)");
		expect(screen).not.toContain("PORTRAIT_UP");
		expect(screen).not.toContain("lockAsync(OrientationLock.LANDSCAPE)");
	});
});
