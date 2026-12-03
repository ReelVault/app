import type { UpdatePhase } from "./update-store";

export function updateProgressPercent(phase: UpdatePhase): number {
	if (phase.status !== "downloading" || phase.totalBytes <= 0) return 0;
	return Math.min(100, Math.max(0, (phase.bytesWritten / phase.totalBytes) * 100));
}

export function updatePhaseSize(phase: UpdatePhase): number | undefined {
	if (phase.status === "downloading" || phase.status === "verifying") return phase.totalBytes;
	if (phase.status === "ready") return phase.size;
	return undefined;
}
