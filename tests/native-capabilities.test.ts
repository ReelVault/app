import { describe, expect, test } from "bun:test";

import {
	classifyPlaybackFailure,
	degradeCapabilities,
	FALLBACK_CAPABILITIES,
	formatCapabilityReport,
	INITIAL_COMPATIBILITY,
	nextCompatibility,
	readHdrTransfers,
	readNativeCapabilities,
} from "../src/common/features/player/native-capabilities";

const probe = (video: string[], audio: string[], hdr?: string[]) => ({
	videoCodecs: async () => video,
	audioCodecs: async () => audio,
	...(hdr === undefined ? {} : { hdrTransfers: async () => hdr }),
});

describe("readNativeCapabilities", () => {
	test("uses what the device probe reports", async () => {
		const capabilities = await readNativeCapabilities(probe(["h264", "h265"], ["aac", "ac3"]));

		expect(capabilities).toEqual({ videoCodecs: ["h264", "h265"], audioCodecs: ["aac", "ac3"], hdrTransfers: [] });
	});

	test("falls back to the conservative list when the module is missing", async () => {
		expect(await readNativeCapabilities(null)).toBe(FALLBACK_CAPABILITIES);
		expect(FALLBACK_CAPABILITIES.videoCodecs).toEqual(["h264"]);
	});

	test("falls back when the probe throws or reports no usable decoders", async () => {
		const throwing = {
			videoCodecs: () => Promise.reject(new Error("no codec list")),
			audioCodecs: async () => ["aac"],
		};

		expect(await readNativeCapabilities(throwing)).toBe(FALLBACK_CAPABILITIES);
		expect(await readNativeCapabilities(probe([], []))).toBe(FALLBACK_CAPABILITIES);
		expect(await readNativeCapabilities(probe(["h265"], ["aac"]))).toBe(FALLBACK_CAPABILITIES);
	});

	test("does not claim 10-bit HEVC when the device only reports 8-bit", async () => {
		expect((await readNativeCapabilities(probe(["h264", "h265"], ["aac"]))).videoCodecs).not.toContain("h265-10bit");
	});

	test("normalizes case, drops duplicates and keys the server does not know", async () => {
		const capabilities = await readNativeCapabilities(probe(["H264", "h264", "bogus", "VP8"], ["AAC", "xyz", "aac"]));

		expect(capabilities.videoCodecs).toEqual(["h264", "vp8"]);
		expect(capabilities.audioCodecs).toEqual(["aac"]);
	});

	test("passes HDR transfers through only on top of a 10-bit HEVC decoder", async () => {
		const hdr = ["smpte2084", "arib-std-b67"];

		expect((await readNativeCapabilities(probe(["h264", "h265", "h265-10bit"], ["aac"], hdr))).hdrTransfers).toEqual(hdr);
		expect((await readNativeCapabilities(probe(["h264", "h265"], ["aac"], hdr))).hdrTransfers).toEqual([]);
	});

	test("ignores unknown HDR transfers and an HDR probe that throws", async () => {
		const video = ["h264", "h265", "h265-10bit"];
		const throwingHdr = {
			...probe(video, ["aac"]),
			hdrTransfers: () => Promise.reject(new Error("no display")),
		};

		expect((await readNativeCapabilities(probe(video, ["aac"], ["smpte2084", "dolby"]))).hdrTransfers).toEqual(["smpte2084"]);
		expect(await readNativeCapabilities(throwingHdr)).toEqual({ videoCodecs: video, audioCodecs: ["aac"], hdrTransfers: [] });
	});

	test("an older native build without the HDR probe still reports its codecs", async () => {
		const capabilities = await readNativeCapabilities(probe(["h264", "h265-10bit"], ["aac"]));

		expect(capabilities.hdrTransfers).toEqual([]);
		expect(capabilities.videoCodecs).toContain("h265-10bit");
	});

	test("re-reads HDR on its own so a display that changes state is picked up", async () => {
		let hdr = [] as string[];
		const module = { ...probe(["h264", "h265-10bit"], ["aac"]), hdrTransfers: async () => hdr };

		expect(await readHdrTransfers(module, ["h264", "h265-10bit"])).toEqual([]);
		hdr = ["smpte2084"];
		expect(await readHdrTransfers(module, ["h264", "h265-10bit"])).toEqual(["smpte2084"]);
		expect(await readHdrTransfers(null, ["h265-10bit"])).toEqual([]);
	});
});

describe("compatibility ladder", () => {
	const full = {
		videoCodecs: ["h264", "h265", "h265-10bit", "av1", "vp9", "vp8"],
		audioCodecs: ["aac", "ac3", "dts", "flac"],
		hdrTransfers: ["smpte2084"],
	};

	test("the initial state keeps what the device reported", () => {
		expect(degradeCapabilities(full, INITIAL_COMPATIBILITY)).toEqual(full);
	});

	test("video level 1 drops HDR, 10-bit and AV1/VP9 but leaves audio alone", () => {
		const degraded = degradeCapabilities(full, { video: 1, audio: 0 });

		expect(degraded.videoCodecs).toEqual(["h264", "h265"]);
		expect(degraded.hdrTransfers).toEqual([]);
		expect(degraded.audioCodecs).toEqual(full.audioCodecs);
	});

	test("audio level 1 drops passthrough-only audio but keeps the video claims and HDR", () => {
		const degraded = degradeCapabilities(full, { video: 0, audio: 1 });

		expect(degraded.audioCodecs).toEqual(["aac", "flac"]);
		expect(degraded.videoCodecs).toEqual(full.videoCodecs);
		expect(degraded.hdrTransfers).toEqual(["smpte2084"]);
	});

	test("level 2 is the conservative fallback per half", () => {
		expect(degradeCapabilities(full, { video: 2, audio: 2 })).toEqual(FALLBACK_CAPABILITIES);
	});

	test("an audio failure only steps audio, a video failure only video, an unknown one both", () => {
		expect(nextCompatibility(INITIAL_COMPATIBILITY, "audio")).toEqual({ video: 0, audio: 1 });
		expect(nextCompatibility(INITIAL_COMPATIBILITY, "video")).toEqual({ video: 1, audio: 0 });
		expect(nextCompatibility(INITIAL_COMPATIBILITY, "unknown")).toEqual({ video: 1, audio: 1 });
	});

	test("runs out of steps per half", () => {
		expect(nextCompatibility({ video: 0, audio: 2 }, "audio")).toBeNull();
		expect(nextCompatibility({ video: 2, audio: 2 }, "unknown")).toBeNull();
		expect(nextCompatibility({ video: 1, audio: 2 }, "unknown")).toEqual({ video: 2, audio: 2 });
	});

	test("blames the renderer the engine error names", () => {
		expect(classifyPlaybackFailure("MediaCodecAudioRenderer error, index=1, format=Format(2, null, video/mp4, audio/eac3)")).toBe("audio");
		expect(classifyPlaybackFailure("MediaCodecVideoRenderer error, index=0")).toBe("video");
		expect(classifyPlaybackFailure("Source error")).toBe("unknown");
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

		expect(formatCapabilityReport(sent, { video: 1, audio: 0 }, module)).toContain("compatibility=video:1,audio:0");
		expect(formatCapabilityReport(sent, INITIAL_COMPATIBILITY, module)).toContain("device=Test");
		expect(formatCapabilityReport(sent, INITIAL_COMPATIBILITY, broken)).toContain("native probe failed");
		expect(formatCapabilityReport(sent, INITIAL_COMPATIBILITY, null)).toContain("native probe unavailable");
	});
});
