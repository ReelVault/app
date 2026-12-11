import { describe, expect, test } from "bun:test";
import { findCueAt, parseSubtitleTrack } from "@/common/lib/srt";
import { arrayOf, checkProperty, custom, stringOf } from "./helpers/property.helper";

const SAMPLE = [
	"1",
	"00:00:01,000 --> 00:00:03,500",
	"Hello <i>world</i>",
	"",
	"2",
	"00:00:04,000 --> 00:00:06,000",
	"Second line",
	"continues here",
	"",
	"3",
	"00:01:00,5 --> 00:01:02,5",
	"WebVTT style",
].join("\n");
const CUES = parseSubtitleTrack(SAMPLE);

describe("parseSubtitleTrack", () => {
	test("parses cues with html stripped", () => {
		expect(CUES).toHaveLength(3);
		expect(CUES[0]?.startMs).toBe(1000);
		expect(CUES[0]?.endMs).toBe(3500);
		expect(CUES[0]?.text).toBe("Hello world");
	});

	test("joins multiline text", () => {
		expect(CUES[1]?.text).toBe("Second line\ncontinues here");
	});

	test("accepts webvtt single-decimal millis", () => {
		expect(CUES[2]?.startMs).toBe(60_500);
	});

	test("ignores blocks without timestamps", () => {
		expect(parseSubtitleTrack("just some text\n\nmore text")).toEqual([]);
	});
});

describe("findCueAt", () => {
	test("finds active cue", () => {
		expect(findCueAt(CUES, 2000)?.text).toBe("Hello world");
		expect(findCueAt(CUES, 5000)?.text).toStartWith("Second line");
	});

	test("returns undefined between and after cues", () => {
		expect(findCueAt(CUES, 3800)).toBeUndefined();
		expect(findCueAt(CUES, 999_999)).toBeUndefined();
	});

	test("handles empty list", () => {
		expect(findCueAt([], 0)).toBeUndefined();
	});

	test("finds a long cue that overlaps later short cues", () => {
		const overlapping = [
			{ startMs: 0, endMs: 10_000, text: "A" },
			{ startMs: 2000, endMs: 3000, text: "B" },
			{ startMs: 4000, endMs: 6000, text: "C" },
		];

		expect(findCueAt(overlapping, 8000)?.text).toBe("A");
		expect(findCueAt(overlapping, 5000)?.text).toBe("C");
		expect(findCueAt(overlapping, 10_000)).toBeUndefined();
	});
});

function renderTimestamp(ms: number): string {
	const hours = Math.floor(ms / 3_600_000);
	const minutes = Math.floor((ms % 3_600_000) / 60_000);
	const seconds = Math.floor((ms % 60_000) / 1000);
	const millis = ms % 1000;

	return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

function renderSrt(cues: ReadonlyArray<{ startMs: number; endMs: number; text: string }>): string {
	return cues
		.map((cue, index) => `${index + 1}\n${renderTimestamp(cue.startMs)} --> ${renderTimestamp(cue.endMs)}\n${cue.text}\n`)
		.join("\n");
}

test("parses back every cue of a rendered SRT track", () => {
	const words = ["alpha", "beta", "gamma", "delta", "s01e02", "x"];
	checkProperty(
		arrayOf(
			custom((random) => {
				const startMs = Math.floor(random() * 359_999_999);
				const text = Array.from({ length: 1 + Math.floor(random() * 4) }, () => words[Math.floor(random() * words.length)]).join(" ");

				return { startMs, endMs: startMs + Math.floor(random() * 10_000), text };
			}),
		),
		(cues) => {
			const parsed = parseSubtitleTrack(renderSrt(cues));
			expect(parsed).toEqual(cues.toSorted((left, right) => left.startMs - right.startMs));
		},
		{ runs: 200, seed: 0x53525450 },
	);
});

test("never throws on arbitrary text", () => {
	checkProperty(
		stringOf(undefined, { maxLength: 40 }),
		(content) => {
			expect(Array.isArray(parseSubtitleTrack(content))).toBe(true);
		},
		{ runs: 300, seed: 0x46555a5a },
	);
});

test("finds exactly the cue that covers the position when cues do not overlap", () => {
	checkProperty(
		custom((random) => {
			const cues: Array<{ startMs: number; endMs: number; text: string }> = [];
			let cursor = 0;
			for (let index = 0; index < 1 + Math.floor(random() * 10); index++) {
				const startMs = cursor + Math.floor(random() * 1000);
				const endMs = startMs + 1 + Math.floor(random() * 1000);
				cues.push({ startMs, endMs, text: `cue ${index}` });
				cursor = endMs;
			}

			const boundary = cues[Math.floor(random() * cues.length)]?.startMs ?? 0;

			return { cues, position: random() < 0.3 ? boundary : Math.floor(random() * (cursor + 500)) };
		}),
		({ cues, position }) => {
			const expected = cues.find((cue) => cue.startMs <= position && position < cue.endMs);

			expect(findCueAt(cues, position)?.text).toBe(expected?.text);
		},
		{ runs: 300, seed: 0x46494e44 },
	);
});

test("never returns a cue that does not cover the position", () => {
	checkProperty(
		custom((random) => {
			const cues = Array.from({ length: Math.floor(random() * 20) }, (_, index) => {
				const startMs = Math.floor(random() * 100);

				return { startMs, endMs: startMs + Math.floor(random() * 100), text: `c${index}` };
			}).toSorted((left, right) => left.startMs - right.startMs);

			return { cues, position: Math.floor(random() * 200) };
		}),
		({ cues, position }) => {
			const found = findCueAt(cues, position);

			expect(found === undefined || (found.startMs <= position && position < found.endMs)).toBe(true);
		},
		{ runs: 300, seed: 0x4f564552 },
	);
});
