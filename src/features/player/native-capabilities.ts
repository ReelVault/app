// Declared playback capabilities of the native shells (ExoPlayer on Android,
// AVPlayer on iOS). Both decode these without server help, including 10-bit
// HEVC/VP9 main profiles; 12-bit has no mobile decode path and is left out so
// the server keeps transcoding it.
export const NATIVE_CAPABILITIES: { videoCodecs: string[]; audioCodecs: string[] } = {
	videoCodecs: ["h264", "h265", "h265-10bit", "vp9", "vp9-10bit", "av1"],
	audioCodecs: ["aac", "mp3", "opus", "flac", "ac3", "eac3", "dts", "alac", "pcm"],
};
