export interface NativeCapabilities {
	videoCodecs: string[];
	audioCodecs: string[];
	/** Transfer functions the whole path (decoder + display) renders untouched; empty means "tone-map to SDR". */
	hdrTransfers: string[];
}

/** What a platform probe can report. Every call is independent so one failing probe never discards the others. */
export interface NativeDecodersModule {
	videoCodecs: () => Promise<string[]>;
	audioCodecs: () => Promise<string[]>;
	hdrTransfers?: () => Promise<string[]>;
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

async function probe(read: (() => Promise<string[]>) | undefined, allowed: ReadonlySet<string>): Promise<string[]> {
	if (read === undefined) return [];
	try {
		return sanitize(await read(), allowed);
	} catch {
		return [];
	}
}

/**
 * HDR passthrough is only meaningful on top of a decoder that handles 10-bit HEVC (the HDR10/HLG carrier).
 * Display state changes at runtime (HDMI hot-plug, TV mode switch), so callers re-read this per session.
 */
export async function readHdrTransfers(module: NativeDecodersModule | null, videoCodecs: readonly string[]): Promise<string[]> {
	if (module === null || !videoCodecs.includes("h265-10bit")) return [];

	return await probe(module.hdrTransfers, HDR_TRANSFER_KEYS);
}

/** Codecs and HDR transfers the device can render, as the server's canonical keys. Never throws. */
export async function readNativeCapabilities(module: NativeDecodersModule | null): Promise<NativeCapabilities> {
	if (module === null) return FALLBACK_CAPABILITIES;

	const [videoCodecs, audioCodecs] = await Promise.all([
		probe(module.videoCodecs, VIDEO_CODEC_KEYS),
		probe(module.audioCodecs, AUDIO_CODEC_KEYS),
	]);
	// h264 is the server's own transcode target: a probe without it is broken, not a codec-poor device.
	const probeWorked = videoCodecs.includes("h264") && audioCodecs.length > 0;
	if (!probeWorked) return FALLBACK_CAPABILITIES;

	return { videoCodecs, audioCodecs, hdrTransfers: await readHdrTransfers(module, videoCodecs) };
}

/**
 * Vendor decoder flags can lie, so a direct-stream session that fails to decode is retried with
 * progressively safer capabilities until the server transcodes to something every device plays.
 * Video and audio degrade independently, so a broken audio decoder does not cost a video transcode.
 * 0 = as probed, 1 = no HDR passthrough, 10-bit, AV1/VP9 or passthrough-only audio, 2 = the conservative fallback.
 */
type CompatibilityLevel = 0 | 1 | 2;

export interface CompatibilityState {
	video: CompatibilityLevel;
	audio: CompatibilityLevel;
}

export const INITIAL_COMPATIBILITY: CompatibilityState = { video: 0, audio: 0 };

export type FailureScope = "video" | "audio" | "unknown";

const SAFE_VIDEO_CODECS: ReadonlySet<string> = new Set(["h264", "h265"]);
const SAFE_AUDIO_CODECS: ReadonlySet<string> = new Set(["aac", "mp3", "opus", "flac", "pcm"]);
const AUDIO_RENDERER_MARKERS = ["MediaCodecAudioRenderer", "AudioSink", "AudioTrack"];
const VIDEO_RENDERER_MARKERS = ["MediaCodecVideoRenderer"];

/** Which half of the pipeline an engine error message blames; unknown when it names neither renderer. */
export function classifyPlaybackFailure(message: string): FailureScope {
	const audio = AUDIO_RENDERER_MARKERS.some((marker) => message.includes(marker));
	const video = VIDEO_RENDERER_MARKERS.some((marker) => message.includes(marker));
	if (audio && !video) return "audio";
	if (video && !audio) return "video";

	return "unknown";
}

function degradeCodecs(codecs: string[], level: CompatibilityLevel, safe: ReadonlySet<string>, fallback: string[]): string[] {
	if (level === 0) return codecs;
	if (level === 1) return codecs.filter((codec) => safe.has(codec));

	return fallback;
}

export function degradeCapabilities(capabilities: NativeCapabilities, state: CompatibilityState): NativeCapabilities {
	return {
		videoCodecs: degradeCodecs(capabilities.videoCodecs, state.video, SAFE_VIDEO_CODECS, FALLBACK_CAPABILITIES.videoCodecs),
		audioCodecs: degradeCodecs(capabilities.audioCodecs, state.audio, SAFE_AUDIO_CODECS, FALLBACK_CAPABILITIES.audioCodecs),
		hdrTransfers: state.video === 0 ? capabilities.hdrTransfers : [],
	};
}

function stepUp(level: CompatibilityLevel): CompatibilityLevel {
	return level === 0 ? 1 : 2;
}

/** The next safer state after a decode failure, or null when nothing safer is left for what failed. */
export function nextCompatibility(state: CompatibilityState, scope: FailureScope): CompatibilityState | null {
	const video = scope === "audio" ? state.video : stepUp(state.video);
	const audio = scope === "video" ? state.audio : stepUp(state.audio);
	if (video === state.video && audio === state.audio) return null;

	return { video, audio };
}

/** Plain-text report of what the app sends the server and what the platform probe saw, for support and tuning. */
export function formatCapabilityReport(sent: NativeCapabilities, state: CompatibilityState, module: NativeDecodersModule | null): string {
	let platform = "native probe unavailable";
	try {
		platform = module?.report?.() ?? platform;
	} catch {
		platform = "native probe failed";
	}

	return [
		`compatibility=video:${state.video},audio:${state.audio}`,
		`sent.videoCodecs=${sent.videoCodecs.join(",")}`,
		`sent.audioCodecs=${sent.audioCodecs.join(",")}`,
		`sent.hdrTransfers=${sent.hdrTransfers.join(",")}`,
		"",
		platform,
	].join("\n");
}
