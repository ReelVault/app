import { currentMessageLocale, t } from "@/common/i18n/messages";
import { formatDecimalForLocale } from "@/common/lib/format";

import { updateFailureMessage } from "./failure-text";
import type { AppRelease } from "./release";
import { isUpdateAvailable } from "./release";
import { updatePhaseSize, updateProgressPercent } from "./update-phase";
import type { UpdatePhase } from "./update-store";

/** Display helpers shared by the phone and TV update screens. */

const UPDATE_DATE = new Intl.DateTimeFormat(currentMessageLocale(), { year: "numeric", month: "long", day: "numeric" });

function formatUpdateDate(value: string | undefined): string | undefined {
	if (value === undefined) return undefined;
	return UPDATE_DATE.format(new Date(value));
}

function formatUpdateSize(bytes: number | undefined): string | undefined {
	if (bytes === undefined || bytes <= 0) return undefined;
	return t().updatesMegabytes(formatDecimalForLocale(bytes / (1024 * 1024), currentMessageLocale()));
}

function updateStatusTitle(phase: UpdatePhase, availableRelease: AppRelease | undefined): string {
	if (phase.status === "ready") return t().updatesInstallReady(phase.release.version);
	if (availableRelease !== undefined) return t().updatesAvailableTitle(availableRelease.version);
	return t().updatesUpToDate();
}

function availableReleaseFor(release: AppRelease | undefined, installedVersion: string): AppRelease | undefined {
	return release !== undefined && isUpdateAvailable(release, installedVersion) ? release : undefined;
}

export function releaseNoteLines(notes: string): string[] {
	return notes
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0);
}

export type UpdateStatusKind = "install-ready" | "failed" | "update-available" | "up-to-date";

export interface UpdateStatusCardModel {
	availableRelease: AppRelease | undefined;
	statusKind: UpdateStatusKind;
	title: string;
	publishedAtLabel: string | undefined;
	sizeLabel: string | undefined;
	downloadingSizeLabel: string | undefined;
	percent: number;
	isDownloading: boolean;
	isVerifying: boolean;
	isInstalling: boolean;
	failureMessage: string | undefined;
	showNoApkNote: boolean;
}

export function updateStatusCardModel(
	release: AppRelease | undefined,
	installedVersion: string,
	phase: UpdatePhase,
): UpdateStatusCardModel {
	const availableRelease = availableReleaseFor(release, installedVersion);
	let statusKind: UpdateStatusKind = "up-to-date";
	if (phase.status === "ready") statusKind = "install-ready";
	else if (phase.status === "error") statusKind = "failed";
	else if (availableRelease !== undefined) statusKind = "update-available";
	return {
		availableRelease,
		statusKind,
		title: updateStatusTitle(phase, availableRelease),
		publishedAtLabel: formatUpdateDate(availableRelease?.publishedAt),
		sizeLabel: phase.status === "downloading" ? undefined : formatUpdateSize(updatePhaseSize(phase)),
		downloadingSizeLabel: phase.status === "downloading" ? formatUpdateSize(phase.totalBytes) : undefined,
		percent: updateProgressPercent(phase),
		isDownloading: phase.status === "downloading",
		isVerifying: phase.status === "verifying",
		isInstalling: phase.status === "installing",
		failureMessage: phase.status === "error" ? updateFailureMessage(phase.failure) : undefined,
		showNoApkNote: availableRelease !== undefined && availableRelease.apkUrl === undefined,
	};
}

type UpdatePrimaryAction = "cancel-download" | "install" | "download" | "none";

export interface UpdateActionModel {
	availableRelease: AppRelease | undefined;
	downloadable: boolean;
	busy: boolean;
	ready: boolean;
	failedInstall: boolean;
	// The phone manual download uses the latest release; the TV fallback requires the available update.
	manualApkUrl: string | undefined;
	availableManualRelease: AppRelease | undefined;
	primaryAction: UpdatePrimaryAction;
	downloadAgain: boolean;
}

export function updateActionModel(release: AppRelease | undefined, installedVersion: string, phase: UpdatePhase): UpdateActionModel {
	const availableRelease = availableReleaseFor(release, installedVersion);
	const downloadable = availableRelease?.apkUrl !== undefined;
	const busy = phase.status === "downloading" || phase.status === "verifying" || phase.status === "installing";
	const ready = phase.status === "ready";
	let primaryAction: UpdatePrimaryAction = "none";
	if (phase.status === "downloading") primaryAction = "cancel-download";
	else if (ready) primaryAction = "install";
	else if (!busy && downloadable) primaryAction = "download";
	return {
		availableRelease,
		downloadable,
		busy,
		ready,
		failedInstall: phase.status === "error" && (phase.failure === "install" || phase.failure === "unsupported"),
		manualApkUrl: phase.status === "error" ? release?.apkUrl : undefined,
		availableManualRelease: phase.status === "error" && availableRelease?.apkUrl !== undefined ? availableRelease : undefined,
		primaryAction,
		downloadAgain: phase.status === "error",
	};
}
