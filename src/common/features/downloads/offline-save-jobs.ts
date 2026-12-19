import { create } from "zustand";

interface OfflineSaveTask {
	/** Whole percent, or null while the server has not reported a total size. */
	percent: number | null;
}

interface OfflineSaveStoreState {
	tasks: Record<string, OfflineSaveTask | undefined>;
}

export const useOfflineSaveStore = create<OfflineSaveStoreState>()(() => ({ tasks: {} }));

const cancelHandlers = new Map<string, () => void>();

export function offlineSavePercent(bytesWritten: number, totalBytes: number): number | null {
	if (!Number.isFinite(totalBytes) || totalBytes <= 0 || !Number.isFinite(bytesWritten)) return null;
	return Math.max(0, Math.min(100, Math.floor((bytesWritten / totalBytes) * 100)));
}

/** Cancel only owns the download phase; a real error during the final move/index must not be hidden as cancelled. */
export function offlineSaveCancelled(aborted: boolean, downloadCompleted: boolean): boolean {
	return aborted && !downloadCompleted;
}

/** Registers one active save per job; false means a save for that job is already running. */
export function beginOfflineSave(jobId: string, cancel: () => void): boolean {
	if (cancelHandlers.has(jobId)) return false;
	cancelHandlers.set(jobId, cancel);
	useOfflineSaveStore.setState((state) => ({
		tasks: { ...state.tasks, [jobId]: { percent: null } },
	}));
	return true;
}

export function isOfflineSaveActive(jobId: string): boolean {
	return cancelHandlers.has(jobId);
}

export function updateOfflineSaveProgress(jobId: string, bytesWritten: number, totalBytes: number): void {
	const percent = offlineSavePercent(bytesWritten, totalBytes);
	useOfflineSaveStore.setState((state) => {
		const current = state.tasks[jobId];
		if (current === undefined || current.percent === percent) return state;
		return { tasks: { ...state.tasks, [jobId]: { percent } } };
	});
}

export function cancelOfflineSave(jobId: string): boolean {
	const cancel = cancelHandlers.get(jobId);
	if (cancel === undefined) return false;
	cancel();
	return true;
}

export function endOfflineSave(jobId: string): void {
	cancelHandlers.delete(jobId);
	useOfflineSaveStore.setState((state) => {
		if (state.tasks[jobId] === undefined) return state;
		return { tasks: Object.fromEntries(Object.entries(state.tasks).filter(([id]) => id !== jobId)) };
	});
}
