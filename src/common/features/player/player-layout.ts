import type { VideoPlayerStatus } from "expo-video";

export interface HorizontalSafeInsets {
	left: number;
	right: number;
}

export interface PlayerHorizontalPadding {
	paddingLeft: number;
	paddingRight: number;
}

/** Player chrome sits in landscape, where notches live on the horizontal edges rather than the top. */
export function playerHorizontalPadding(insets: HorizontalSafeInsets, base: number): PlayerHorizontalPadding {
	return {
		paddingLeft: Math.max(base, insets.left),
		paddingRight: Math.max(base, insets.right),
	};
}

/** The engine reports "loading" while starting and whenever playback rebuffers. */
export function playerBufferingForStatus(status: VideoPlayerStatus): boolean {
	return status === "loading";
}

export interface PlayerLoadingInput {
	sessionReady: boolean;
	buffering: boolean;
	hasError: boolean;
}

/** Keep the loading indicator until the engine is ready and while it buffers mid-playback. */
export function playerLoadingVisible({ sessionReady, buffering, hasError }: PlayerLoadingInput): boolean {
	if (hasError) return false;
	return !sessionReady || buffering;
}
