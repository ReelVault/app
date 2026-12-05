import { describe, expect, test } from "bun:test";
import { findCueAt, parseSubtitleTrack } from "@/lib/srt";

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
