export interface StepperBounds {
	min: number;
	max: number;
	step: number;
}

export function clampStepperValue(value: number, bounds: StepperBounds): number {
	return Math.min(bounds.max, Math.max(bounds.min, value));
}

export function stepStepperValue(value: number, bounds: StepperBounds, direction: 1 | -1): number {
	return clampStepperValue(value + direction * bounds.step, bounds);
}
