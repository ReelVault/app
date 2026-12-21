import { describe, expect, mock, test } from "bun:test";

import type { TvGridItem } from "@/platforms/tv/ui/tv-grid-item";

await mock.module("expo-constants", () => ({
	default: { expoConfig: { extra: {} } },
}));

const { firstEnabledIndex } = await import("@/platforms/tv/ui/tv-grid-item");

function item(id: string, disabled?: boolean): TvGridItem {
	return { id, title: id, disabled };
}

describe("firstEnabledIndex", () => {
	test("an empty list has no enabled item", () => {
		expect(firstEnabledIndex([])).toBe(-1);
	});

	test("a leading enabled item is the first stop", () => {
		expect(firstEnabledIndex([item("a"), item("b", true)])).toBe(0);
	});

	test("disabled leading items are skipped for the first openable one", () => {
		expect(firstEnabledIndex([item("a", true), item("b", true), item("c")])).toBe(2);
	});

	test("a list of only disabled items has no enabled item", () => {
		expect(firstEnabledIndex([item("a", true), item("b", true)])).toBe(-1);
	});

	test("explicitly enabled items count as enabled", () => {
		expect(firstEnabledIndex([item("a", true), item("b", false)])).toBe(1);
	});
});
