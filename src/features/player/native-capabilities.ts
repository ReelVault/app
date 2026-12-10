export interface NativeCapabilities {
	videoCodecs: string[];
	audioCodecs: string[];
	/** Transfer functions the whole path (decoder + display) renders untouched; empty means "tone-map to SDR". */
	hdrTransfers: string[];
}

/** What a platform probe can report. Every call is independent so one failing probe never discards the others. */
export interface NativeDecodersModule {
	videoCodecs: () => string[];
	audioCodecs: () => string[];
	hdrTransfers?: () => string[];
	report?: () => string;
}

// Canonical keys of the server's VIDEO_CODEC_MAP / AUDIO_CODEC_MAP (plus the "-10bit" probes).
// Anything else a probe reports would be ignored by the server, so it is dropped here.
const VIDEO_CODEC_KEYS: ReadonlySet<string> = new Set([
	"h264",
	"h265",
	"h265-10bit",
	"av1",
	"vp9",
	"vp9-10bit",
	"vp8",
	"mpeg2",
	"mpeg4",
	"wmv",
]);
const AUDIO_CODEC_KEYS: ReadonlySet<string> = new Set([
	"aac",
	"mp3",
	"opus",
	"vorbis",
	"ac3",
	"eac3",
	"truehd",
	"dts",
	"flac",
	"pcm",
	"alac",
]);
const HDR_TRANSFER_KEYS: ReadonlySet<string> = new Set(["smpte2084", "arib-std-b67"]);

// Used only when no platform probe exists (Expo Go, unit tests): what every phone and TV
// plays without server help. Claiming more would risk a black screen; claiming less only
// costs a transcode.
export const FALLBACK_CAPABILITIES: NativeCapabilities = {
	videoCodecs: ["h264"],
	audioCodecs: ["aac", "mp3"],
	hdrTransfers: [],
};

function sanitize(reported: unknown, allowed: ReadonlySet<string>): string[] {
	if (!Array.isArray(reported)) return [];
	const keys = new Set<string>();
	for (const entry of reported) {
		if (typeof entry !== "string") continue;
		const key = entry.trim().toLowerCase();
		if (allowed.has(key)) keys.add(key);
	}

	return [...keys];
}

function probe(read: (() => string[]) | undefined, allowed: ReadonlySet<string>): string[] {
	if (read === undefined) return [];
	try {
		return sanitize(read(), allowed);
	} catch {
		return [];
	}
}

/**
 * HDR passthrough is only meaningful on top of a decoder that handles 10-bit HEVC (the HDR10/HLG carrier).
 * Display state changes at runtime (HDMI hot-plug, TV mode switch), so callers re-read this per session.
 */
export function readHdrTransfers(module: NativeDecodersModule | null, videoCodecs: readonly string[]): string[] {
	if (module === null || !videoCodecs.includes("h265-10bit")) return [];

	return probe(module.hdrTransfers, HDR_TRANSFER_KEYS);
}

/** Codecs and HDR transfers the device can render, as the server's canonical keys. Never throws. */
export function readNativeCapabilities(module: NativeDecodersModule | null): NativeCapabilities {
	if (module === null) return FALLBACK_CAPABILITIES;

	const videoCodecs = probe(module.videoCodecs, VIDEO_CODEC_KEYS);
	const audioCodecs = probe(module.audioCodecs, AUDIO_CODEC_KEYS);
	// h264 is the server's own transcode target: a probe without it is broken, not a codec-poor device.
	const probeWorked = videoCodecs.includes("h264") && audioCodecs.length > 0;
	if (!probeWorked) return FALLBACK_CAPABILITIES;

	return { videoCodecs, audioCodecs, hdrTransfers: readHdrTransfers(module, videoCodecs) };
}

/**
 * Vendor decoder flags can lie, so a direct-stream session that fails to decode is retried with
 * progressively safer capabilities until the server transcodes to something every device plays.
 * 0 = as probed, 1 = no HDR passthrough, 10-bit, AV1/VP9 or passthrough-only audio, 2 = the conservative fallback.
 */
export type CompatibilityLevel = 0 | 1 | 2;

const SAFE_VIDEO_CODECS: ReadonlySet<string> = new Set(["h264", "h265", "vp8", "mpeg2", "mpeg4"]);
const SAFE_AUDIO_CODECS: ReadonlySet<string> = new Set(["aac", "mp3", "opus", "flac", "pcm"]);

export function degradeCapabilities(capabilities: NativeCapabilities, level: CompatibilityLevel): NativeCapabilities {
	if (level === 0) return capabilities;
	if (level === 2) return FALLBACK_CAPABILITIES;

	return {
		videoCodecs: capabilities.videoCodecs.filter((codec) => SAFE_VIDEO_CODECS.has(codec)),
		audioCodecs: capabilities.audioCodecs.filter((codec) => SAFE_AUDIO_CODECS.has(codec)),
		hdrTransfers: [],
	};
}

/** The next safer level after a decode failure, or null when nothing safer is left. */
export function nextCompatibilityLevel(level: CompatibilityLevel): 1 | 2 | null {
	if (level === 0) return 1;
	if (level === 1) return 2;

	return null;
}

/** Plain-text report of what the app sends the server and what the platform probe saw, for support and tuning. */
export function formatCapabilityReport(sent: NativeCapabilities, level: CompatibilityLevel, module: NativeDecodersModule | null): string {
	let platform = "native probe unavailable";
	try {
		platform = module?.report?.() ?? platform;
	} catch {
		platform = "native probe failed";
	}

	return [
		`compatibilityLevel=${level}`,
		`sent.videoCodecs=${sent.videoCodecs.join(",")}`,
		`sent.audioCodecs=${sent.audioCodecs.join(",")}`,
		`sent.hdrTransfers=${sent.hdrTransfers.join(",")}`,
		"",
		platform,
	].join("\n");
}
