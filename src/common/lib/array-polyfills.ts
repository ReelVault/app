export function installArrayPolyfills(): void {
	if (Array.prototype.toSorted === undefined) {
		Object.defineProperty(Array.prototype, "toSorted", {
			configurable: true,
			writable: true,
			value(this: unknown[], compareFn?: (a: unknown, b: unknown) => number): unknown[] {
				return [...this].sort(compareFn);
			},
		});
	}
}
