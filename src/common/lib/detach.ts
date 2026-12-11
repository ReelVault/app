export function detach(promise: Promise<unknown>): void {
	const report = async (): Promise<void> => {
		try {
			await promise;
		} catch (error: unknown) {
			console.warn("Detached promise rejected", error);
		}
	};
	setTimeout((): unknown => report(), 0);
}
