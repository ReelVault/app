import { describe, expect, test } from "bun:test";

import { frameAroundPoints } from "@/common/features/session/qr-frame";

import { arrayOf, checkProperty, custom, integer } from "./helpers/property.helper";

const coordinate = integer(-500, 500);
const point = custom((random) => ({ x: coordinate.generate(random), y: coordinate.generate(random) }));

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

	test("a non-empty frame is the tight bounding box of every point", () => {
		checkProperty(
			arrayOf(point, { minLength: 1, maxLength: 12 }),
			(points) => {
				const frame = frameAroundPoints(points);
				if (frame === undefined) throw new Error("a non-empty point list must give a frame");

				expect(frame.width).toBeGreaterThanOrEqual(0);
				expect(frame.height).toBeGreaterThanOrEqual(0);
				for (const entry of points) {
					expect(entry.x).toBeGreaterThanOrEqual(frame.left);
					expect(entry.x).toBeLessThanOrEqual(frame.left + frame.width);
					expect(entry.y).toBeGreaterThanOrEqual(frame.top);
					expect(entry.y).toBeLessThanOrEqual(frame.top + frame.height);
				}
				expect(points.some((entry) => entry.x === frame.left)).toBe(true);
				expect(points.some((entry) => entry.x === frame.left + frame.width)).toBe(true);
				expect(points.some((entry) => entry.y === frame.top)).toBe(true);
				expect(points.some((entry) => entry.y === frame.top + frame.height)).toBe(true);
			},
			{ runs: 300, seed: 0x51524642 },
		);
	});

	test("the frame does not depend on the order the corners arrive in", () => {
		checkProperty(
			arrayOf(point, { minLength: 2, maxLength: 12 }),
			(points) => {
				const frame = frameAroundPoints(points);
				const sorted = points.toSorted((left, right) => left.x - right.x || left.y - right.y);

				expect(frameAroundPoints(sorted)).toEqual(frame);
				expect(frameAroundPoints(points.toReversed())).toEqual(frame);
			},
			{ runs: 300, seed: 0x4f524452 },
		);
	});
});
