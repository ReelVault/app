export interface LatestRead {
	run(): Promise<void>;
	cancel(): void;
}

/** Runs reads through one gate so an older answer can never overwrite the newest one. */
export function createLatestRead<T>(load: () => Promise<T>, apply: (value: T) => void): LatestRead {
	let latest = 0;
	return {
		async run() {
			latest += 1;
			const token = latest;
			const value = await load();
			if (token === latest) apply(value);
		},
		cancel() {
			latest += 1;
		},
	};
}
