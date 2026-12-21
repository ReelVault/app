import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";

import { ReelVaultError } from "@reelvault/sdk/client";

import {
	clampSeekTarget,
	controlsHeldByInteraction,
	findActiveMarker,
	findChapterIndex,
	formatTime,
	isNearEnd,
	isSpuriousEnd,
	releasePlaybackSession,
	retryOnConflict,
	shouldShowNextEpisode,
	shownDurationFor,
	subtitleContentId,
	takeAutoSkipMarker,
} from "../src/common/features/player/player-logic";
import { checkProperty, custom } from "./helpers/property.helper";

const intro = { id: "intro-1", type: "intro", startSeconds: 10, endSeconds: 40 };
const credits = { id: "credits-1", type: "credits", startSeconds: 600, endSeconds: 700 };

describe("releasePlaybackSession", () => {
	const RELEASE_URL = "http://192.168.1.10:3030/v1/playback-sessions/session-1/release";

	afterEach(() => {
		mock.restore();
	});

	test("a session the server already ended counts as released without a warning", async () => {
		const warn = spyOn(console, "warn").mockImplementation(() => undefined);
		const gone = new ReelVaultError(404, "Not Found", { code: "stream.session_not_found" }, RELEASE_URL);

		await expect(releasePlaybackSession(() => Promise.reject(gone))).resolves.toBeUndefined();
		expect(warn).not.toHaveBeenCalled();
	});

	test("a release that fails for another reason is reported and never rejects", async () => {
		const warn = spyOn(console, "warn").mockImplementation(() => undefined);
		const broken = new ReelVaultError(500, "Internal Server Error", { code: "server.boom" }, RELEASE_URL);

		await expect(releasePlaybackSession(() => Promise.reject(broken))).resolves.toBeUndefined();
		expect(warn).toHaveBeenCalledTimes(1);
	});

	test("a successful release resolves without a warning", async () => {
		const warn = spyOn(console, "warn").mockImplementation(() => undefined);

		await expect(releasePlaybackSession(() => Promise.resolve(undefined))).resolves.toBeUndefined();
		expect(warn).not.toHaveBeenCalled();
	});
});

describe("retryOnConflict", () => {
	test("retries a conflict after each backoff delay until the attempt succeeds", async () => {
		const waits: number[] = [];
		let attempts = 0;

		const result = await retryOnConflict({
			attempt: () => {
				attempts += 1;
				if (attempts < 3) return Promise.reject(new Error("conflict"));
				return Promise.resolve("created");
			},
			isConflict: () => true,
			isCancelled: () => false,
			delaysMs: [300, 600],
			wait: (ms) => {
				waits.push(ms);
				return Promise.resolve();
			},
		});

		expect(result).toBe("created");
		expect(attempts).toBe(3);
		expect(waits).toEqual([300, 600]);
	});

	test("stops during a conflict backoff without starting the next attempt when cancelled", async () => {
		let cancelled = false;
		let attempts = 0;
		const waits: number[] = [];

		const result = await retryOnConflict({
			attempt: () => {
				attempts += 1;
				return Promise.reject(new Error("conflict"));
			},
			isConflict: () => true,
			isCancelled: () => cancelled,
			delaysMs: [300, 600],
			wait: (ms) => {
				waits.push(ms);
				cancelled = true;
				return Promise.resolve();
			},
		});

		expect(result).toBeUndefined();
		expect(attempts).toBe(1);
		expect(waits).toEqual([300]);
	});

	test("never starts an attempt when already cancelled before the loop", async () => {
		let attempts = 0;

		const result = await retryOnConflict({
			attempt: () => {
				attempts += 1;
				return Promise.resolve("created");
			},
			isConflict: () => true,
			isCancelled: () => true,
			delaysMs: [300],
			wait: () => Promise.resolve(),
		});

		expect(result).toBeUndefined();
		expect(attempts).toBe(0);
	});

	test("rethrows a non-conflict error immediately without waiting", async () => {
		let waits = 0;

		await expect(
			retryOnConflict({
				attempt: () => Promise.reject(new Error("boom")),
				isConflict: () => false,
				isCancelled: () => false,
				delaysMs: [300],
				wait: () => {
					waits += 1;
					return Promise.resolve();
				},
			}),
		).rejects.toThrow("boom");
		expect(waits).toBe(0);
	});

	test("throws the last conflict after exhausting every delay and attempt", async () => {
		let attempts = 0;
		const waits: number[] = [];

		await expect(
			retryOnConflict({
				attempt: () => {
					attempts += 1;
					return Promise.reject(new Error(`conflict-${attempts}`));
				},
				isConflict: () => true,
				isCancelled: () => false,
				delaysMs: [300, 600],
				wait: (ms) => {
					waits.push(ms);
					return Promise.resolve();
				},
			}),
		).rejects.toThrow("conflict-3");
		expect(attempts).toBe(3);
		expect(waits).toEqual([300, 600]);
	});
});

describe("formatTime", () => {
	test("formats minutes and seconds", () => {
		expect(formatTime(0)).toBe("00:00");
		expect(formatTime(75.9)).toBe("01:15");
	});

	test("adds hours when needed and clamps negatives", () => {
		expect(formatTime(3725)).toBe("01:02:05");
		expect(formatTime(-4)).toBe("00:00");
	});
});

describe("skip markers", () => {
	test("finds a marker only inside its range and only for skippable types", () => {
		expect(findActiveMarker([intro], 10)?.id).toBe("intro-1");
		expect(findActiveMarker([intro], 40)).toBeNull();
		expect(findActiveMarker([{ ...intro, type: "other" }], 20)).toBeNull();
	});

	test("auto-skips a marker once, respecting preferences", () => {
		const skipped = new Set<string>();
		const prefs = { intro: true, credits: false, recap: false };
		expect(takeAutoSkipMarker([intro, credits], 15, skipped, prefs)?.id).toBe("intro-1");
		expect(takeAutoSkipMarker([intro, credits], 16, skipped, prefs)).toBeNull();
		expect(takeAutoSkipMarker([credits], 650, skipped, prefs)).toBeNull();
	});
});

describe("chapters", () => {
	test("picks the last chapter that started at or before the position", () => {
		const chapters = [
			{ id: "a", startSeconds: 0 },
			{ id: "b", startSeconds: 120 },
			{ id: "c", startSeconds: 300 },
		] as Parameters<typeof findChapterIndex>[0];
		expect(findChapterIndex(chapters, 0)).toBe(0);
		expect(findChapterIndex(chapters, 250)).toBe(1);
		expect(findChapterIndex(chapters, -1)).toBe(-1);
	});
});

describe("seek and duration", () => {
	test("clamps seek targets to the duration", () => {
		expect(clampSeekTarget(-5, 100)).toBe(0);
		expect(clampSeekTarget(150, 100)).toBe(100);
		expect(clampSeekTarget(42, 0)).toBe(42);
	});

	test("prefers the view duration when it is positive", () => {
		expect(shownDurationFor(3600, 90)).toBe(3600);
		expect(shownDurationFor(0, 90)).toBe(90);
		expect(shownDurationFor(null, 90)).toBe(90);
	});
});

describe("next episode", () => {
	test("is near the end inside the last 30 seconds, but not during the opening 10 seconds", () => {
		expect(isNearEnd(1000, { mediaFileId: "next" }, 970)).toBe(true);
		expect(isNearEnd(1000, { mediaFileId: "next" }, 969)).toBe(false);
		expect(isNearEnd(1000, { mediaFileId: "next" }, 900)).toBe(false);
		expect(isNearEnd(1000, { mediaFileId: "next" }, 10)).toBe(false);
		expect(isNearEnd(15, { mediaFileId: "next" }, 11)).toBe(true);
		expect(isNearEnd(1000, null, 990)).toBe(false);
	});

	test("shows the button only near the end, not after ending, and with controls visible", () => {
		expect(shouldShowNextEpisode(true, false, true)).toBe(true);
		expect(shouldShowNextEpisode(true, true, true)).toBe(false);
		expect(shouldShowNextEpisode(true, false, false)).toBe(false);
	});
});

describe("controlsHeldByInteraction", () => {
	const noHolds = { paused: false, ended: false, scrubbing: false, pickerOpen: false, chaptersOpen: false };

	test("nothing held lets the auto-hide timer run", () => {
		expect(controlsHeldByInteraction(noHolds)).toBe(false);
	});

	test("each single hold keeps the controls visible", () => {
		expect(controlsHeldByInteraction({ ...noHolds, paused: true })).toBe(true);
		expect(controlsHeldByInteraction({ ...noHolds, ended: true })).toBe(true);
		expect(controlsHeldByInteraction({ ...noHolds, scrubbing: true })).toBe(true);
		expect(controlsHeldByInteraction({ ...noHolds, pickerOpen: true })).toBe(true);
		expect(controlsHeldByInteraction({ ...noHolds, chaptersOpen: true })).toBe(true);
	});
});

describe("isSpuriousEnd", () => {
	test("ignores an end event far from the real end", () => {
		expect(isSpuriousEnd(7200, 1800)).toBe(true);
	});

	test("accepts an end event near the real end or with an unknown duration", () => {
		expect(isSpuriousEnd(7200, 7190)).toBe(false);
		expect(isSpuriousEnd(0, 100)).toBe(false);
	});
});

test("a seek target is never negative and never past a known duration", () => {
	checkProperty(
		custom((random) => ({ target: (random() * 2 - 1) * 10_000, duration: (random() * 2 - 0.5) * 10_000 })),
		({ target, duration }) => {
			const clamped = clampSeekTarget(target, duration);

			expect(clamped).toBeGreaterThanOrEqual(0);
			if (duration > 0) expect(clamped).toBeLessThanOrEqual(duration);
		},
		{ runs: 500, seed: 0x5345454b },
	);
});

test("a seek target inside the duration is kept exactly and clamping is monotone", () => {
	checkProperty(
		custom((random) => {
			const duration = 1 + random() * 10_000;
			const target = random() * duration;

			return { duration, target, delta: random() * 1_000 };
		}),
		({ duration, target, delta }) => {
			expect(clampSeekTarget(target, duration)).toBe(target);
			expect(clampSeekTarget(target + delta, duration)).toBeGreaterThanOrEqual(clampSeekTarget(target, duration));
		},
		{ runs: 500, seed: 0x4d4f4e4f },
	);
});

test("an end event is spurious exactly when it lands more than the margin before the end", () => {
	checkProperty(
		custom((random) => {
			const duration = Math.floor(random() * 10_000);

			return { duration, current: duration - 20 + Math.floor(random() * 7) - 3 };
		}),
		({ duration, current }) => {
			expect(isSpuriousEnd(duration, current)).toBe(duration > 0 && current < duration - 20);
		},
		{ runs: 500, seed: 0x53505552 },
	);
});

test("an unknown duration never makes an end event spurious", () => {
	checkProperty(
		custom((random) => ({ duration: -Math.floor(random() * 10_000), current: Math.floor(random() * 10_000) })),
		({ duration, current }) => {
			expect(isSpuriousEnd(duration, current)).toBe(false);
		},
		{ runs: 200, seed: 0x554e4b4e },
	);
});

describe("subtitleContentId", () => {
	const tracks = [{ id: "embedded-text", extractable: true }, { id: "external" }, { id: "pgs", extractable: false }];

	test("loads the text of embedded and external tracks alike", () => {
		expect(subtitleContentId(tracks, "embedded-text")).toBe("embedded-text");
		expect(subtitleContentId(tracks, "external")).toBe("external");
	});

	test("loads nothing for an image track, no selection or an unknown id", () => {
		expect(subtitleContentId(tracks, "pgs")).toBeUndefined();
		expect(subtitleContentId(tracks, null)).toBeUndefined();
		expect(subtitleContentId(undefined, "external")).toBeUndefined();
	});
});
