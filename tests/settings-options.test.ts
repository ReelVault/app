import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "pl" }],
}));

const { maxAgeDaysForValue, maxAgeValueFor, nextUpOptions, nextUpOptionsFor } = await import("@/common/features/settings/settings-options");

const presetValues = ["all", "7", "30", "90", "365"];

describe("next-up max-age options", () => {
	test("null maps to the presets and the 'all' value", () => {
		expect(maxAgeValueFor(null)).toBe("all");
		expect(nextUpOptionsFor(null).map((option) => option.value)).toEqual(presetValues);
		expect(nextUpOptionsFor(null)).toEqual(nextUpOptions);
	});

	test("a preset day count maps to its preset value without a custom option", () => {
		expect(maxAgeValueFor(7)).toBe("7");
		expect(nextUpOptionsFor(7).map((option) => option.value)).toEqual(presetValues);
	});

	test("a non-preset day count keeps its own option instead of 'all'", () => {
		expect(maxAgeValueFor(14)).toBe("14");
		const options = nextUpOptionsFor(14);
		expect(options.map((option) => option.value)).toEqual([...presetValues, "14"]);
		expect(options.find((option) => option.value === "14")?.label).toContain("14");
	});

	test("zero is a custom value, not 'all'", () => {
		expect(maxAgeValueFor(0)).toBe("0");
		const options = nextUpOptionsFor(0);
		expect(options.map((option) => option.value)).toEqual([...presetValues, "0"]);
		expect(options.find((option) => option.value === "0")?.label).toContain("0");
	});

	test("option values round-trip back to day counts", () => {
		expect(maxAgeDaysForValue("all")).toBeNull();
		expect(maxAgeDaysForValue("7")).toBe(7);
		expect(maxAgeDaysForValue("14")).toBe(14);
		expect(maxAgeDaysForValue("0")).toBe(0);
		expect(maxAgeDaysForValue(maxAgeValueFor(3650))).toBe(3650);
	});
});
