import { describe, expect, test } from "bun:test";
import {
	degradeCapabilities,
	FALLBACK_CAPABILITIES,
	formatCapabilityReport,
	nextCompatibilityLevel,
	readHdrTransfers,
	readNativeCapabilities,
} from "../src/features/player/native-capabilities";

const probe = (video: string[], audio: string[], hdr?: string[]) => ({
	videoCodecs: () => video,
	audioCodecs: () => audio,
	...(hdr === undefined ? {} : { hdrTransfers: () => hdr }),
});

describe("readNativeCapabilities", () => {
	test("uses what the device probe reports", () => {
		const capabilities = readNativeCapabilities(probe(["h264", "h265"], ["aac", "ac3"]));

		expect(capabilities).toEqual({ videoCodecs: ["h264", "h265"], audioCodecs: ["aac", "ac3"], hdrTransfers: [] });
	});

	test("falls back to the conservative list when the module is missing", () => {
		expect(readNativeCapabilities(null)).toBe(FALLBACK_CAPABILITIES);
		expect(FALLBACK_CAPABILITIES.videoCodecs).toEqual(["h264"]);
	});

	test("falls back when the probe throws or reports no usable decoders", () => {
		const throwing = {
			videoCodecs: () => {
				throw new Error("no codec list");
			},
			audioCodecs: () => ["aac"],
		};

		expect(readNativeCapabilities(throwing)).toBe(FALLBACK_CAPABILITIES);
		expect(readNativeCapabilities(probe([], []))).toBe(FALLBACK_CAPABILITIES);
		expect(readNativeCapabilities(probe(["h265"], ["aac"]))).toBe(FALLBACK_CAPABILITIES);
	});

	test("does not claim 10-bit HEVC when the device only reports 8-bit", () => {
		expect(readNativeCapabilities(probe(["h264", "h265"], ["aac"])).videoCodecs).not.toContain("h265-10bit");
	});

	test("normalizes case, drops duplicates and keys the server does not know", () => {
		const capabilities = readNativeCapabilities(probe(["H264", "h264", "bogus", "VP8"], ["AAC", "xyz", "aac"]));

		expect(capabilities.videoCodecs).toEqual(["h264", "vp8"]);
		expect(capabilities.audioCodecs).toEqual(["aac"]);
	});

	test("passes HDR transfers through only on top of a 10-bit HEVC decoder", () => {
		const hdr = ["smpte2084", "arib-std-b67"];

		expect(readNativeCapabilities(probe(["h264", "h265", "h265-10bit"], ["aac"], hdr)).hdrTransfers).toEqual(hdr);
		expect(readNativeCapabilities(probe(["h264", "h265"], ["aac"], hdr)).hdrTransfers).toEqual([]);
	});

	test("ignores unknown HDR transfers and an HDR probe that throws", () => {
		const video = ["h264", "h265", "h265-10bit"];
		const throwingHdr = {
			...probe(video, ["aac"]),
			hdrTransfers: () => {
				throw new Error("no display");
			},
		};

		expect(readNativeCapabilities(probe(video, ["aac"], ["smpte2084", "dolby"])).hdrTransfers).toEqual(["smpte2084"]);
		expect(readNativeCapabilities(throwingHdr)).toEqual({ videoCodecs: video, audioCodecs: ["aac"], hdrTransfers: [] });
	});

	test("an older native build without the HDR probe still reports its codecs", () => {
		const capabilities = readNativeCapabilities(probe(["h264", "h265-10bit"], ["aac"]));

		expect(capabilities.hdrTransfers).toEqual([]);
		expect(capabilities.videoCodecs).toContain("h265-10bit");
	});

	test("re-reads HDR on its own so a display that changes state is picked up", () => {
		let hdr = [] as string[];
		const module = { ...probe(["h264", "h265-10bit"], ["aac"]), hdrTransfers: () => hdr };

		expect(readHdrTransfers(module, ["h264", "h265-10bit"])).toEqual([]);
		hdr = ["smpte2084"];
		expect(readHdrTransfers(module, ["h264", "h265-10bit"])).toEqual(["smpte2084"]);
		expect(readHdrTransfers(null, ["h265-10bit"])).toEqual([]);
	});
});

describe("compatibility ladder", () => {
	const full = {
		videoCodecs: ["h264", "h265", "h265-10bit", "av1", "vp9", "vp8"],
		audioCodecs: ["aac", "ac3", "dts", "flac"],
		hdrTransfers: ["smpte2084"],
	};

	test("level 0 keeps what the device reported", () => {
		expect(degradeCapabilities(full, 0)).toBe(full);
	});

	test("level 1 drops HDR, 10-bit, AV1/VP9 and passthrough-only audio", () => {
		expect(degradeCapabilities(full, 1)).toEqual({ videoCodecs: ["h264", "h265", "vp8"], audioCodecs: ["aac", "flac"], hdrTransfers: [] });
	});

	test("level 2 is the conservative fallback", () => {
		expect(degradeCapabilities(full, 2)).toBe(FALLBACK_CAPABILITIES);
	});

	test("steps 0 to 1 to 2, then runs out", () => {
		expect(nextCompatibilityLevel(0)).toBe(1);
		expect(nextCompatibilityLevel(1)).toBe(2);
		expect(nextCompatibilityLevel(2)).toBeNull();
	});
});

describe("formatCapabilityReport", () => {
	test("includes what was sent and the platform dump, and survives a throwing probe", () => {
		const sent = { videoCodecs: ["h264"], audioCodecs: ["aac"], hdrTransfers: [] };
		const module = { ...probe(["h264"], ["aac"]), report: () => "device=Test" };
		const broken = {
			...probe(["h264"], ["aac"]),
			report: () => {
				throw new Error("boom");
			},
		};

		expect(formatCapabilityReport(sent, 1, module)).toContain("compatibilityLevel=1");
		expect(formatCapabilityReport(sent, 1, module)).toContain("device=Test");
		expect(formatCapabilityReport(sent, 0, broken)).toContain("native probe failed");
		expect(formatCapabilityReport(sent, 0, null)).toContain("native probe unavailable");
	});
});
