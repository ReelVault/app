/** Bound on waiting for storage hydration before the splash hands over to a recovery screen. */
export const HYDRATION_TIMEOUT_MS = 5_000;

export function splashReady(hydrated: boolean, hydrationTimedOut: boolean): boolean {
	return hydrated || hydrationTimedOut;
}

export function hydrationFallbackVisible(hydrated: boolean, hydrationTimedOut: boolean): boolean {
	return !hydrated && hydrationTimedOut;
}
