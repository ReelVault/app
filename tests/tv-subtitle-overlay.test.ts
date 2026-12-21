import { describe, expect, mock, test } from "bun:test";

import type { ReactElement } from "react";

await mock.module("react-native", () => ({
	Dimensions: { get: () => ({ height: 540, width: 960 }) },
	Platform: { OS: "android" },
	StyleSheet: { create: (styles: Record<string, unknown>) => styles },
	Text: "Text",
	View: "View",
}));

await mock.module("@/common/features/player/use-visible-cue-text", () => ({
	useVisibleCueText: () => "Hello cue",
}));

const { createPlaybackClock } = await import("@/common/features/player/playback-clock");
const { TvSubtitleOverlay } = await import("@/platforms/tv/screens/player/tv-subtitle-overlay");

interface RenderedOverlay {
	anchorStyle: Array<Record<string, unknown>>;
	barStyle: Array<Record<string, unknown>>;
	textColor: string;
	textStyle: Array<Record<string, unknown>>;
	text: string;
}

function renderOverlay(preferences: Parameters<typeof TvSubtitleOverlay>[0]["preferences"], raised = false): RenderedOverlay {
	const element = TvSubtitleOverlay({
		clock: createPlaybackClock(),
		streamStartTime: 0,
		cues: [],
		subtitlesVisible: true,
		subtitleDelayMs: 0,
		raised,
		preferences,
	}) as unknown as ReactElement<{
		style: unknown;
		children: ReactElement<{ style: unknown; children: ReactElement<{ style: unknown; color: string; children: string }> }>;
	}>;
	const anchorStyles = (Array.isArray(element.props.style) ? element.props.style : [element.props.style]) as Array<Record<string, unknown>>;
	const bar = element.props.children;
	const textElement = bar.props.children;
	const textStyles = (Array.isArray(textElement.props.style) ? textElement.props.style : [textElement.props.style]) as Array<
		Record<string, unknown>
	>;
	return {
		anchorStyle: anchorStyles,
		barStyle: (Array.isArray(bar.props.style) ? bar.props.style : [bar.props.style]) as Array<Record<string, unknown>>,
		textColor: textElement.props.color,
		textStyle: textStyles,
		text: textElement.props.children,
	};
}

describe("TvSubtitleOverlay", () => {
	test("absent preferences keep the previous TV defaults: 22px bottom, no raised offset change", () => {
		const rendered = renderOverlay(undefined);

		expect(rendered.text).toBe("Hello cue");
		expect(rendered.anchorStyle).toContainEqual({ bottom: 56 });
		expect(rendered.textStyle).toContainEqual(expect.objectContaining({ fontSize: 22, lineHeight: 30 }));
	});

	test("raised (controls shown) keeps the previous raised bottom offset at the default position", () => {
		expect(renderOverlay(undefined, true).anchorStyle).toContainEqual({ bottom: 210 });
	});

	test("non-default preferences drive size, color, background and position", () => {
		const rendered = renderOverlay({
			subtitleSize: "extra-large",
			subtitleColor: "yellow",
			subtitleBackground: "solid",
			subtitlePosition: "top",
		});

		expect(rendered.textStyle).toContainEqual(expect.objectContaining({ fontSize: 36 }));
		expect(rendered.textColor).toBe("#FFE066");
		expect(rendered.barStyle).toContainEqual(expect.objectContaining({ backgroundColor: "#000000" }));
		expect(rendered.anchorStyle).toContainEqual(expect.objectContaining({ top: expect.any(Number) }));
		expect(rendered.anchorStyle).not.toContainEqual(expect.objectContaining({ bottom: expect.any(Number) }));
	});

	test("middle position centers vertically instead of anchoring to an edge", () => {
		const rendered = renderOverlay({ subtitlePosition: "middle" });

		expect(rendered.anchorStyle).toContainEqual(expect.objectContaining({ top: 0, bottom: 0, justifyContent: "center" }));
	});

	test("a transparent background preference renders a transparent bar (text shadow keeps it legible)", () => {
		const rendered = renderOverlay({ subtitleBackground: "none" });

		expect(rendered.barStyle).toContainEqual(expect.objectContaining({ backgroundColor: "transparent" }));
		expect(rendered.textStyle).toContainEqual(expect.objectContaining({ textShadowColor: "rgba(0,0,0,0.95)" }));
	});
});
