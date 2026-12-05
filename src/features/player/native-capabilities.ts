export interface NativeCapabilities {
	videoCodecs: string[];
	audioCodecs: string[];
}

export interface NativeDecodersModule {
	videoCodecs: () => string[];
	audioCodecs: () => string[];
}

// Conservative fallback for shells without a decoder probe (iOS AVPlayer decodes 10-bit HEVC/VP9
// main profiles without server help; 12-bit has no mobile decode path, so the server keeps
// transcoding it). Android replaces this with what MediaCodecList really reports.
export const FALLBACK_CAPABILITIES: NativeCapabilities = {
	videoCodecs: ["h264", "h265", "h265-10bit", "vp9", "vp9-10bit", "av1"],
	audioCodecs: ["aac", "mp3", "opus", "flac", "ac3", "eac3", "dts", "alac", "pcm"],
};

/** Codecs the device can decode, as the server's canonical keys. Never throws; falls back to the static list. */
export function readNativeCapabilities(module: NativeDecodersModule | null): NativeCapabilities {
	if (module === null) return FALLBACK_CAPABILITIES;
	try {
		const videoCodecs = module.videoCodecs();
		const audioCodecs = module.audioCodecs();
		if (!videoCodecs.includes("h264") || audioCodecs.length === 0) return FALLBACK_CAPABILITIES;

		return { videoCodecs, audioCodecs };
	} catch {
		return FALLBACK_CAPABILITIES;
	}
}
