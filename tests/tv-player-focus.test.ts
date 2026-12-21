import { describe, expect, test } from "bun:test";

import {
	controlDefaultFocus,
	controlFocusRows,
	moveFocus,
	optionFocusId,
	pickerDefaultFocus,
	pickerFocusableIds,
	pickerFocusRows,
	pickerRowAccessibilityState,
	resolveFocus,
	TV_FOCUS,
	type TvFocusRows,
} from "@/platforms/tv/screens/player/tv-player-focus";

const IDLE_CONTROLS = {
	ended: false,
	hasNext: false,
	showSubtitles: false,
	showAudio: false,
	skipVisible: false,
	promptNextVisible: false,
};

describe("controlFocusRows", () => {
	test("playing shows the seek row and the play buttons", () => {
		expect(controlFocusRows(IDLE_CONTROLS)).toEqual([[TV_FOCUS.bar], [TV_FOCUS.play, TV_FOCUS.seekBack, TV_FOCUS.seekForward]]);
	});

	test("the end state offers its own actions and no play buttons", () => {
		const rows = controlFocusRows({ ...IDLE_CONTROLS, ended: true });
		expect(rows[0]).toEqual([TV_FOCUS.endPrimary, TV_FOCUS.endBack]);
		expect(rows.flat()).not.toContain(TV_FOCUS.play);
	});

	test("visible prompts, subtitle, audio and next-episode buttons join in order", () => {
		const rows = controlFocusRows({
			ended: false,
			hasNext: true,
			showSubtitles: true,
			showAudio: true,
			skipVisible: true,
			promptNextVisible: true,
		});

		expect(rows).toEqual([
			[TV_FOCUS.skip, TV_FOCUS.promptNext],
			[TV_FOCUS.bar],
			[TV_FOCUS.play, TV_FOCUS.seekBack, TV_FOCUS.seekForward, TV_FOCUS.subtitles, TV_FOCUS.audio, TV_FOCUS.nextEpisode],
		]);
	});

	test("next episode is not offered after the last one ended", () => {
		const rows = controlFocusRows({ ...IDLE_CONTROLS, hasNext: true, ended: true });
		expect(rows.flat()).not.toContain(TV_FOCUS.nextEpisode);
	});
});

describe("controlDefaultFocus", () => {
	test("starts on play, or on the primary end action once ended", () => {
		expect(controlDefaultFocus(false)).toBe(TV_FOCUS.play);
		expect(controlDefaultFocus(true)).toBe(TV_FOCUS.endPrimary);
	});
});

describe("optionFocusId and pickerFocusRows", () => {
	test("option ids are prefixed and every option gets its own row", () => {
		expect(optionFocusId("pl")).toBe("option:pl");
		expect(pickerFocusRows([optionFocusId("pl"), optionFocusId("en")])).toEqual([["option:pl"], ["option:en"]]);
	});

	test("disabled rows are skipped by D-pad focus and the default focus falls back to an enabled row", () => {
		const options = [
			{ key: "off", selected: false },
			{ key: "none", selected: false, disabled: true },
		];
		expect(pickerFocusableIds(options)).toEqual(["option:off"]);
		expect(pickerDefaultFocus(options)).toBe("option:off");
		expect(
			pickerDefaultFocus([
				{ key: "off", selected: true },
				{ key: "none", selected: false, disabled: true },
			]),
		).toBe("option:off");
		expect(pickerDefaultFocus([{ key: "only", selected: true, disabled: true }])).toBeNull();
	});

	test("picker row accessibility state exposes disabled to screen readers", () => {
		expect(pickerRowAccessibilityState(false, true)).toEqual({ selected: false, disabled: true });
		expect(pickerRowAccessibilityState(true, false)).toEqual({ selected: true, disabled: false });
	});
});

describe("resolveFocus", () => {
	const rows: TvFocusRows = [["a", "b"], ["c"]];

	test("keeps the focused id while it is on screen", () => {
		expect(resolveFocus(rows, "b", "a")).toBe("b");
	});

	test("falls back to the preferred id when the focused one disappeared", () => {
		expect(resolveFocus(rows, "gone", "c")).toBe("c");
	});

	test("takes the first id when neither is on screen", () => {
		expect(resolveFocus(rows, "gone", "also-gone")).toBe("a");
		expect(resolveFocus([], "gone", "also-gone")).toBeNull();
	});
});

describe("moveFocus", () => {
	const rows: TvFocusRows = [["a", "b", "c"], ["d"], ["e", "f"]];

	test("left and right move inside a row and stop at its edges", () => {
		expect(moveFocus(rows, "b", "left")).toBe("a");
		expect(moveFocus(rows, "b", "right")).toBe("c");
		expect(moveFocus(rows, "a", "left")).toBe("a");
		expect(moveFocus(rows, "c", "right")).toBe("c");
	});

	test("down and up keep the column where the target row is long enough, else clamp", () => {
		expect(moveFocus(rows, "b", "down")).toBe("d");
		expect(moveFocus(rows, "d", "down")).toBe("e");
		expect(moveFocus(rows, "c", "down")).toBe("d");
		expect(moveFocus(rows, "f", "up")).toBe("d");
	});

	test("moving past the first or last row stays put, in both directions", () => {
		expect(moveFocus(rows, "a", "up")).toBe("a");
		expect(moveFocus(rows, "e", "down")).toBe("e");
	});

	test("an unknown or absent focus starts at the first id", () => {
		expect(moveFocus(rows, null, "down")).toBe("a");
		expect(moveFocus(rows, "gone", "right")).toBe("a");
		expect(moveFocus([], null, "down")).toBeNull();
	});
});
