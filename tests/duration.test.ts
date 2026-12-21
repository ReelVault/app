import { describe, expect, test } from "bun:test";

import { formatMinutes } from "@/common/lib/duration";

describe("formatMinutes", () => {
	test("zero minutes reads as 0m", () => {
		expect(formatMinutes(0)).toBe("0m");
	});

	test("under an hour reads as plain minutes", () => {
		expect(formatMinutes(45)).toBe("45m");
	});

	test("an exact hour still shows the zero minutes", () => {
		expect(formatMinutes(60)).toBe("1h 0m");
	});

	test("hours and remaining minutes combine", () => {
		expect(formatMinutes(150)).toBe("2h 30m");
	});
});
