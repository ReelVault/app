import { describe, expect, test } from "bun:test";
import { frameAroundPoints } from "@/features/session/qr-frame";

describe("QR frame around detected corner points", () => {
	test("no corner points give no frame", () => {
		expect(frameAroundPoints([])).toBeUndefined();
	});

	test("the frame covers the corners whatever order they arrive in", () => {
		const frame = frameAroundPoints([
			{ x: 120, y: 80 },
			{ x: 40, y: 200 },
			{ x: 40, y: 80 },
			{ x: 120, y: 200 },
		]);

		expect(frame).toEqual({ left: 40, top: 80, width: 80, height: 120 });
	});

	test("a single point gives an empty frame at that point", () => {
		expect(frameAroundPoints([{ x: 10, y: 20 }])).toEqual({ left: 10, top: 20, width: 0, height: 0 });
	});
});
