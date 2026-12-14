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

/**
 * Runs an action and hands a rejection to `onFailure` instead of letting it escape to `detach`,
 * which only logs it: the caller reports the failure (toast, refreshed state) in `onFailure`.
 */
export async function runWithFailureReport(run: () => Promise<void>, onFailure: () => void): Promise<void> {
	try {
		await run();
	} catch {
		onFailure();
	}
}
