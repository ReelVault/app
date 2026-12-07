import { t } from "@/i18n/messages";
import type { AppRelease } from "./release";
import { isUpdateAvailable } from "./release";
import type { UpdatePhase } from "./update-store";

/** Display helpers shared by the phone and TV update screens. */

export function formatUpdateDate(value: string | undefined): string | undefined {
	if (value === undefined) return undefined;
	return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

export function formatUpdateSize(bytes: number | undefined): string | undefined {
	if (bytes === undefined || bytes <= 0) return undefined;
	return t().updatesMegabytes((bytes / (1024 * 1024)).toFixed(1));
}

export function updateStatusTitle(phase: UpdatePhase, availableRelease: AppRelease | undefined): string {
	if (phase.status === "ready") return t().updatesInstallReady(phase.release.version);
	if (availableRelease !== undefined) return t().updatesAvailableTitle(availableRelease.version);
	return t().updatesUpToDate();
}

export function availableReleaseFor(release: AppRelease | undefined, installedVersion: string): AppRelease | undefined {
	return release !== undefined && isUpdateAvailable(release, installedVersion) ? release : undefined;
}
