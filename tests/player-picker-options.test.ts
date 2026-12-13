import { describe, expect, mock, test } from "bun:test";
import type { PickerOption } from "@/common/features/player/player-picker-options";
import { noop } from "@/common/lib/noop";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { selectedOptionIndex } = await import("@/common/features/player/player-picker-options");

function option(key: string, selected: boolean): PickerOption {
	return { key, label: key, selected, onSelect: noop };
}

describe("selectedOptionIndex", () => {
	test("returns undefined when nothing is selected", () => {
		expect(selectedOptionIndex([])).toBeUndefined();
		expect(selectedOptionIndex([option("a", false), option("b", false)])).toBeUndefined();
	});

	test("points at the selected Off entry", () => {
		expect(selectedOptionIndex([option("off", true), option("sub-1", false)])).toBe(0);
	});

	test("points at the selected track", () => {
		expect(selectedOptionIndex([option("audio-1", false), option("audio-2", false), option("audio-3", true)])).toBe(2);
	});
});
