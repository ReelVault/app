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

// Reference copy of the pre-optimization parser. The rewritten parser must
// produce identical cues on every document generated below.
const OLD_TIMESTAMP_REGEX = /^(\d+):(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/;
const OLD_SHORT_TIMESTAMP_REGEX = /^\d{1,2}:\d{1,2}[.,]/;
const OLD_CRLF_REGEX = /\r\n/g;
const OLD_BLOCK_SPLIT_REGEX = /\n{2,}/;
const OLD_HTML_TAG_REGEX = /<\/?[^>]+>/g;
const OLD_WHITESPACE_SPLIT_REGEX = /\s+/;
const OLD_LINE_SPLIT_REGEX = /\n/;

function oldParseTimestamp(value: string): number | undefined {
	const normalized = value.trim();
	const withHours = OLD_SHORT_TIMESTAMP_REGEX.test(normalized) ? `00:${normalized}` : normalized;
	const match = OLD_TIMESTAMP_REGEX.exec(withHours);
	if (!match) return undefined;
	const hours = Number.parseInt(match[1], 10);
	const minutes = Number.parseInt(match[2], 10);
	const seconds = Number.parseInt(match[3], 10);
	const millis = Number.parseInt(match[4].padEnd(3, "0"), 10);
	return hours * 3_600_000 + minutes * 60_000 + seconds * 1000 + millis;
}

function oldParse(content: string): ReturnType<typeof parseSubtitleTrack> {
	const cues: ReturnType<typeof parseSubtitleTrack> = [];
	const normalized = content.includes("\r") ? content.replace(OLD_CRLF_REGEX, "\n") : content;
	const blocks = normalized.trim().split(OLD_BLOCK_SPLIT_REGEX);
	for (const block of blocks) {
		const lines = block.split(OLD_LINE_SPLIT_REGEX);
		let separatorIndex = -1;
		for (let index = 0; index < lines.length; index++) {
			const line = lines[index];
			if (line.trim().length === 0) continue;
			if (line.includes("-->")) {
				separatorIndex = index;
				break;
			}
		}
		if (separatorIndex < 0) continue;
		const separator = lines[separatorIndex];
		const arrowIndex = separator.indexOf("-->");
		const startMs = oldParseTimestamp(separator.slice(0, arrowIndex));
		const endMs = oldParseTimestamp(
			separator
				.slice(arrowIndex + 3)
				.trim()
				.split(OLD_WHITESPACE_SPLIT_REGEX)[0],
		);
		if (startMs === undefined || endMs === undefined) continue;
		let text = "";
		for (let index = separatorIndex + 1; index < lines.length; index++) {
			const line = lines[index];
			if (line.trim().length === 0) continue;
			text = text.length === 0 ? line : `${text}\n${line}`;
		}
		if (text.includes("<")) text = text.replace(OLD_HTML_TAG_REGEX, "");
		text = text.trim();
		if (text.length === 0) continue;
		cues.push({ startMs, endMs, text });
	}
	let ordered = true;
	for (let index = 1; index < cues.length; index++) {
		if (cues[index - 1].startMs > cues[index].startMs) {
			ordered = false;
			break;
		}
	}
	return ordered ? cues : cues.toSorted((a, b) => a.startMs - b.startMs);
}

function mulberry32(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let value = state;
		value = Math.imul(value ^ (value >>> 15), value | 1);
		value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
	};
}

function pickRandom<T>(random: () => number, values: readonly T[]): T {
	const value = values[Math.floor(random() * values.length)];
	if (value === undefined) throw new Error("pickRandom from empty list");
	return value;
}

function randomInt(random: () => number, bound: number): number {
	return Math.floor(random() * bound);
}

function randomComponent(random: () => number, value: number): string {
	return String(value).padStart(random() < 0.6 ? 2 : 1, "0");
}

function randomFrac(random: () => number): string {
	let frac = "";
	for (let index = 0; index < 1 + randomInt(random, 3); index++) frac += String(randomInt(random, 10));
	return frac;
}

function randomTimestampToken(random: () => number): string {
	const separator = random() < 0.5 ? "," : ".";
	const frac = randomFrac(random);
	if (random() < 0.3) {
		const minutes = randomComponent(random, randomInt(random, 100));
		const seconds = randomComponent(random, randomInt(random, 100));
		return `${minutes}:${seconds}${separator}${frac}`;
	}
	const hours = random() < 0.05 ? 100 + randomInt(random, 900) : randomInt(random, 3);
	const minutes = randomComponent(random, random() < 0.08 ? 60 + randomInt(random, 40) : randomInt(random, 60));
	const seconds = randomComponent(random, random() < 0.08 ? 60 + randomInt(random, 40) : randomInt(random, 60));
	return `${randomComponent(random, hours)}:${minutes}:${seconds}${separator}${frac}`;
}

const MALFORMED_TIMESTAMP_LINES = [
	"00:00:01,000 -->",
	"--> 00:00:02,000",
	"-->",
	"00:00:01,000 -> 00:00:02,000",
	"00:00:01,0000 --> 00:00:02,000",
	"12:34 --> 12:35,000",
	"12:34,5678 --> 12:35,000",
	"aa:bb:cc,ddd --> 00:00:02,000",
	"junk 00:00:01,000 --> 00:00:02,000",
	"00:00:01,000 --> junk",
	"00:00:01,000 --> 00:00:02,000extra",
	"0:0 --> 0:0,0",
	":: --> ::",
	"00:00:01 --> 00:00:02",
];

function randomTimestampLine(random: () => number): string {
	if (random() < 0.12) return pickRandom(random, MALFORMED_TIMESTAMP_LINES);
	const spacing = pickRandom(random, [" --> ", " --> ", "-->", "\t-->\t", "  -->  ", " -->"]);
	let line = `${randomTimestampToken(random)}${spacing}${randomTimestampToken(random)}`;
	if (random() < 0.15) line += pickRandom(random, [" X1:10 X2:20", " position:50%", " align:start"]);
	if (random() < 0.05) line = ` ${line} `;
	return line;
}

const TEXT_LINE_POOL = [
	"Hello world",
	"second line",
	"<i>italic</i>",
	"<b><u>bold</u></b>",
	"plain <not closed",
	"a < b and c > d",
	"<>",
	"  leading spaces",
	"trailing spaces  ",
	"\ttabbed",
	"text --> arrow inside",
	"café ☃",
	"--",
	"x",
	"   ",
	"\t",
	"multi   internal   spaces",
	'<span class="x">tagged</span>',
	"5 < 10 > 3",
	"",
	"a\rb",
	"\u00a0nbsp\u00a0",
];

function randomBlock(random: () => number): string {
	const lines: string[] = [];
	const roll = random();
	if (roll < 0.12) {
		for (let index = 0; index < 1 + randomInt(random, 3); index++) {
			lines.push(pickRandom(random, [...TEXT_LINE_POOL, "WEBVTT", "just some text", "00:00:01,000"]));
		}
	} else if (roll < 0.2) {
		lines.push(pickRandom(random, MALFORMED_TIMESTAMP_LINES));
		lines.push(randomTimestampLine(random));
		lines.push(pickRandom(random, TEXT_LINE_POOL));
	} else {
		if (random() < 0.7) lines.push(String(randomInt(random, 1000)));
		if (random() < 0.15) lines.push(pickRandom(random, ["WEBVTT", "note: hi", "   ", "\t"]));
		lines.push(randomTimestampLine(random));
		for (let index = 0; index < 1 + randomInt(random, 3); index++) {
			if (random() < 0.08) {
				lines.push("<i");
				lines.push(">continued");
			} else if (random() < 0.05) {
				lines.push(randomTimestampLine(random));
			} else {
				lines.push(pickRandom(random, TEXT_LINE_POOL));
			}
		}
		if (random() < 0.1) lines.push(pickRandom(random, ["   ", "\t", ""]));
	}
	let block = lines[0] ?? "";
	for (let index = 1; index < lines.length; index++) {
		block += `${pickRandom(random, ["\n", "\n", "\n", "\r\n", "\r\n", "\r"])}${lines[index] ?? ""}`;
	}
	return block;
}

function randomDocument(random: () => number): string {
	let document = pickRandom(random, ["", "", "", "\ufeff", "preamble\n\n", "\n\n", "  \n"]);
	const blockCount = randomInt(random, 7);
	for (let index = 0; index < blockCount; index++) {
		if (index > 0) document += pickRandom(random, ["\n\n", "\r\n\r\n", "\n\r\n", "\r\n\n", "\n\n\n", "\r\n\r\n\r\n"]);
		document += randomBlock(random);
	}
	document += pickRandom(random, [
		"",
		"\n",
		"\n\n",
		"\n\ntrailing junk",
		"\r\n",
		"\r\n\r\n00:00:09,000 -->",
		" trailing",
		"\n-->",
		"\n\n\n junk\nmore",
	]);
	return document;
}

test("parseSubtitleTrack matches the reference parser on random SRT documents", () => {
	const random = mulberry32(0x53525431);
	let cases = 0;
	for (let index = 0; index < 2000; index++) {
		const document = randomDocument(random);
		const actual = parseSubtitleTrack(document);
		const expected = oldParse(document);
		if (JSON.stringify(actual) !== JSON.stringify(expected)) {
			throw new Error(
				`parity mismatch on case ${index}: ${JSON.stringify(document)}\nactual=${JSON.stringify(actual)}\nexpected=${JSON.stringify(expected)}`,
			);
		}
		expect(actual).toEqual(expected);
		cases += 1;
	}
	expect(cases).toBe(2000);
});
