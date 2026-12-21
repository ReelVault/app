import { describe, expect, test } from "bun:test";

import { clampStepperValue, type StepperBounds, stepStepperValue } from "@/common/lib/stepper";

const CONTINUE_WATCHING: StepperBounds = { min: 0, max: 240, step: 1 };
const RESUME_REWIND: StepperBounds = { min: 0, max: 30, step: 5 };

describe("clampStepperValue", () => {
	test("keeps values inside the bounds unchanged", () => {
		expect(clampStepperValue(120, CONTINUE_WATCHING)).toBe(120);
		expect(clampStepperValue(0, CONTINUE_WATCHING)).toBe(0);
		expect(clampStepperValue(240, CONTINUE_WATCHING)).toBe(240);
	});

	test("clamps values outside the bounds", () => {
		expect(clampStepperValue(-1, CONTINUE_WATCHING)).toBe(0);
		expect(clampStepperValue(241, CONTINUE_WATCHING)).toBe(240);
	});
});

describe("stepStepperValue", () => {
	test("increments by step within the bounds", () => {
		expect(stepStepperValue(0, CONTINUE_WATCHING, 1)).toBe(1);
		expect(stepStepperValue(239, CONTINUE_WATCHING, 1)).toBe(240);
	});

	test("does not wrap past max when incrementing", () => {
		expect(stepStepperValue(240, CONTINUE_WATCHING, 1)).toBe(240);
		expect(stepStepperValue(245, CONTINUE_WATCHING, 1)).toBe(240);
	});

	test("decrements by step within the bounds", () => {
		expect(stepStepperValue(10, RESUME_REWIND, -1)).toBe(5);
		expect(stepStepperValue(3, RESUME_REWIND, -1)).toBe(0);
	});

	test("does not wrap past min when decrementing", () => {
		expect(stepStepperValue(0, RESUME_REWIND, -1)).toBe(0);
		expect(stepStepperValue(-3, RESUME_REWIND, -1)).toBe(0);
	});
});
