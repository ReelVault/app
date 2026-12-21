import { describe, expect, mock, test } from "bun:test";

import type { ReactElement } from "react";

await mock.module("react-native", () => ({
	Platform: { OS: "android" },
	StyleSheet: { create: (styles: Record<string, unknown>) => styles },
	Text: "Text",
	View: "View",
}));

await mock.module("@/common/features/player/use-visible-cue-text", () => ({
	useVisibleCueText: () => "Hello cue",
}));

const { createPlaybackClock } = await import("@/common/features/player/playback-clock");
const { PlayerSubtitleOverlay } = await import("@/platforms/phone/ui/player/player-subtitle-overlay");

interface ElementProps {
	style: unknown;
	children: ReactElement<{ style: unknown; children: ReactElement<{ style: unknown; children: string }> }>;
}

function renderPhoneOverlay(preferences: Parameters<typeof PlayerSubtitleOverlay>[0]["preferences"]): {
	barStyle: Array<Record<string, unknown>>;
	textStyle: Array<Record<string, unknown>>;
} {
	const element = PlayerSubtitleOverlay({
		clock: createPlaybackClock(),
		streamStartTime: 0,
		cues: [],
		subtitlesVisible: true,
		subtitleDelayMs: 0,
		preferences,
	}) as ReactElement<ElementProps>;
	const bar = element.props.children;
	const barStyles = (Array.isArray(bar.props.style) ? bar.props.style : [bar.props.style]) as Array<Record<string, unknown>>;
	const textElement = bar.props.children;
	const textStyles = (Array.isArray(textElement.props.style) ? textElement.props.style : [textElement.props.style]) as Array<
		Record<string, unknown>
	>;
	return { barStyle: barStyles, textStyle: textStyles };
}

describe("PlayerSubtitleOverlay (phone)", () => {
	test("defaults are unchanged: normal size (16), white on semi-transparent bar", () => {
		const rendered = renderPhoneOverlay(undefined);

		expect(rendered.textStyle).toContainEqual(expect.objectContaining({ color: "#FFFFFF", fontSize: 16 }));
		expect(rendered.barStyle).toContainEqual(expect.objectContaining({ backgroundColor: "rgba(0, 0, 0, 0.6)" }));
	});

	test("non-default preferences map exactly as before the shared resolver extraction", () => {
		const rendered = renderPhoneOverlay({
			subtitleSize: "extra-large",
			subtitleColor: "cyan",
			subtitleBackground: "solid",
			subtitlePosition: "top",
		});

		expect(rendered.textStyle).toContainEqual(expect.objectContaining({ color: "#67E8F9", fontSize: 22 }));
		expect(rendered.barStyle).toContainEqual(expect.objectContaining({ backgroundColor: "#000000" }));
	});
});
