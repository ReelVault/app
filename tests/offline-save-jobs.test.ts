import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	beginOfflineSave,
	cancelOfflineSave,
	endOfflineSave,
	isOfflineSaveActive,
	offlineSaveCancelled,
	offlineSavePercent,
	updateOfflineSaveProgress,
	useOfflineSaveStore,
} from "@/common/features/downloads/offline-save-jobs";

const activeIds: string[] = [];

function begin(jobId: string, cancel: () => void = () => undefined): boolean {
	const started = beginOfflineSave(jobId, cancel);
	if (started) activeIds.push(jobId);
	return started;
}

function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

afterEach(() => {
	for (const jobId of activeIds.splice(0)) endOfflineSave(jobId);
	useOfflineSaveStore.setState({ tasks: {} });
});

describe("offlineSavePercent", () => {
	test("reports whole percents when a total is known", () => {
		expect(offlineSavePercent(0, 1000)).toBe(0);
		expect(offlineSavePercent(423, 1000)).toBe(42);
		expect(offlineSavePercent(1000, 1000)).toBe(100);
	});

	test("returns null without a usable total and clamps out-of-range values", () => {
		expect(offlineSavePercent(500, -1)).toBeNull();
		expect(offlineSavePercent(500, 0)).toBeNull();
		expect(offlineSavePercent(500, Number.NaN)).toBeNull();
		expect(offlineSavePercent(Number.NaN, 1000)).toBeNull();
		expect(offlineSavePercent(2000, 1000)).toBe(100);
		expect(offlineSavePercent(-10, 1000)).toBe(0);
	});
});

describe("offlineSaveCancelled", () => {
	test("an abort before the download completes is a cancellation", () => {
		expect(offlineSaveCancelled(true, false)).toBe(true);
	});

	test("an abort after the download completed never hides a real finalize error", () => {
		expect(offlineSaveCancelled(true, true)).toBe(false);
		expect(offlineSaveCancelled(false, false)).toBe(false);
		expect(offlineSaveCancelled(false, true)).toBe(false);
	});
});

describe("offline save job registry", () => {
	test("one active save per job and duplicates are rejected without replacing the cancel handler", () => {
		let cancels = 0;
		const first = begin("job-1", () => {
			cancels += 1;
		});
		expect(first).toBe(true);
		const duplicate = begin("job-1", () => {
			throw new Error("duplicate handler must not be registered");
		});
		expect(duplicate).toBe(false);
		expect(isOfflineSaveActive("job-1")).toBe(true);
		expect(cancelOfflineSave("job-1")).toBe(true);
		expect(cancels).toBe(1);
	});

	test("progress updates the store only when the whole percent changes", () => {
		begin("job-2");
		expect(useOfflineSaveStore.getState().tasks["job-2"]).toEqual({ percent: null });
		updateOfflineSaveProgress("job-2", 100, 1000);
		expect(useOfflineSaveStore.getState().tasks["job-2"]).toEqual({ percent: 10 });
		const snapshot = useOfflineSaveStore.getState().tasks;
		updateOfflineSaveProgress("job-2", 105, 1000);
		expect(useOfflineSaveStore.getState().tasks).toBe(snapshot);
		updateOfflineSaveProgress("job-2", 250, 1000);
		expect(useOfflineSaveStore.getState().tasks["job-2"]).toEqual({ percent: 25 });
	});

	test("ending a save clears progress and allows the job to be saved again", () => {
		begin("job-3");
		updateOfflineSaveProgress("job-3", 1, 2);
		endOfflineSave("job-3");
		activeIds.length = 0;
		expect(isOfflineSaveActive("job-3")).toBe(false);
		expect(useOfflineSaveStore.getState().tasks["job-3"]).toBeUndefined();
		expect(cancelOfflineSave("job-3")).toBe(false);
		expect(begin("job-3")).toBe(true);
		expect(useOfflineSaveStore.getState().tasks["job-3"]).toEqual({ percent: null });
	});

	test("cancelling an unknown job reports false", () => {
		expect(cancelOfflineSave("missing-job")).toBe(false);
	});
});

describe("download implementation", () => {
	test("the offline save uses a cancellable task with progress and registers cleanup", () => {
		const files = compactSource("src/common/features/downloads/offline-files.ts");
		expect(files).not.toContain("File.downloadFileAsync");
		expect(files).toContain("File.createDownloadTask(");
		expect(files).toContain("signal:controller.signal");
		expect(files).toContain("updateOfflineSaveProgress(copy.jobId,bytesWritten,totalBytes)");
		expect(files).toContain("beginOfflineSave(copy.jobId,()=>controller.abort())");
		expect(files).toContain("endOfflineSave(copy.jobId)");
		expect(files).toContain("if(controller.signal.aborted||downloaded===null)thrownewOfflineSaveCancelledError();downloadCompleted=true;");
		expect(files).toContain("if(offlineSaveCancelled(controller.signal.aborted,downloadCompleted))thrownewOfflineSaveCancelledError();");
	});

	test("the downloads screen shows progress and cancel for an active save instead of a local spinner", () => {
		const screen = compactSource("src/platforms/phone/screens/downloads.tsx");
		expect(screen).not.toContain("localBusyJobId");
		expect(screen).toContain("useOfflineSaveStore(");
		expect(screen).toContain("t().downloadsSaving(saveTask.percent)");
		expect(screen).toContain("cancelOfflineSave(job.id)");
	});
});
