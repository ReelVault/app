export async function withBusy<T>(setBusy: (busy: boolean) => void, run: () => Promise<T>): Promise<T> {
	setBusy(true);
	try {
		return await run();
	} finally {
		setBusy(false);
	}
}

export async function withCleanup<T>(run: () => Promise<T>, cleanup: () => void): Promise<T> {
	try {
		return await run();
	} finally {
		cleanup();
	}
}
