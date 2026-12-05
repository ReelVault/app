import { describe, expect, test } from "bun:test";
import { FALLBACK_CAPABILITIES, readNativeCapabilities } from "../src/features/player/native-capabilities";

describe("readNativeCapabilities", () => {
	test("uses what the device decoder probe reports", () => {
		const module = { videoCodecs: () => ["h264", "h265"], audioCodecs: () => ["aac", "ac3"] };

		expect(readNativeCapabilities(module)).toEqual({ videoCodecs: ["h264", "h265"], audioCodecs: ["aac", "ac3"] });
	});

	test("falls back to the static list when the module is missing", () => {
		expect(readNativeCapabilities(null)).toBe(FALLBACK_CAPABILITIES);
	});

	test("falls back when the probe throws or reports no usable decoders", () => {
		const throwing = {
			videoCodecs: () => {
				throw new Error("no codec list");
			},
			audioCodecs: () => ["aac"],
		};
		const empty = { videoCodecs: () => [], audioCodecs: () => [] };

		expect(readNativeCapabilities(throwing)).toBe(FALLBACK_CAPABILITIES);
		expect(readNativeCapabilities(empty)).toBe(FALLBACK_CAPABILITIES);
	});

	test("does not claim 10-bit HEVC when the device only reports 8-bit", () => {
		const module = { videoCodecs: () => ["h264", "h265"], audioCodecs: () => ["aac"] };

		expect(readNativeCapabilities(module).videoCodecs).not.toContain("h265-10bit");
	});
});
