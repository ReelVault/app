import { useQuery } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { useCallback, useEffect } from "react";
import { AppState, Platform } from "react-native";

import { LocalKvPersistentStore } from "@/common/api/local-kv";
import { queryClient, retryQueryWhileOnline } from "@/common/api/queries/query-client";
import { deviceNotificationBridge } from "@/common/features/notifications/device-bridge";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";

import { DISMISSED_UPDATE_KEY, UPDATE_CHECK_STALE_TIME_MS } from "./constants";
import { clearDownloadedUpdates, downloadUpdateAsync, existingUpdateFile, type VerifiedApkDigest, verifyUpdateAsync } from "./download";
import { updateFailureOf } from "./errors";
import { installApkAsync } from "./install";
import { installedAppVersion } from "./installed-version";
import { APP_PLATFORM } from "./platform";
import { type AppRelease, fetchLatestRelease, isUpdateAvailable, toAppRelease } from "./release";
import { selectAvailableUpdate, type UpdatePhase, useUpdateStore } from "./update-store";

const store = new LocalKvPersistentStore();

let activeDownload: AbortController | undefined;
let activeInstall = false;
let verifiedDownload: VerifiedApkDigest | undefined;

type SetPhase = (phase: UpdatePhase) => void;
type ReadyPhase = Extract<UpdatePhase, { status: "ready" }>;

async function readDismissedVersion(): Promise<string | undefined> {
	try {
		return await store.get(DISMISSED_UPDATE_KEY);
	} catch {
		return undefined;
	}
}

async function runDownload(release: AppRelease, controller: AbortController, setPhase: SetPhase): Promise<void> {
	const totalBytes = release.apkSize ?? 0;
	try {
		const file = await downloadUpdateAsync(release, {
			signal: controller.signal,
			onProgress: (progress) => {
				setPhase({
					status: "downloading",
					release,
					bytesWritten: progress.bytesWritten,
					totalBytes: progress.totalBytes > 0 ? progress.totalBytes : totalBytes,
				});
			},
		});
		setPhase({ status: "verifying", release, totalBytes: file.size });
		const digest = await verifyUpdateAsync(file, release);
		verifiedDownload = { uri: file.uri, size: file.size, digest };
		setPhase({ status: "ready", release, fileUri: file.uri, size: file.size });
		if (AppState.currentState !== "active") detach(deviceNotificationBridge().notifyUpdateReady(release.version));
	} catch (error) {
		if (controller.signal.aborted) {
			setPhase({ status: "available", release });
		} else {
			setPhase({ status: "error", release, failure: updateFailureOf(error) });
		}
	} finally {
		activeDownload = undefined;
	}
}

async function runInstall(ready: ReadyPhase, setPhase: SetPhase): Promise<void> {
	try {
		const file = new File(ready.fileUri);
		if (!file.exists) {
			setPhase({ status: "available", release: ready.release });
			return;
		}
		await verifyUpdateAsync(file, ready.release, verifiedDownload);
		await installApkAsync(file);
		setPhase({ status: "ready", release: ready.release, fileUri: ready.fileUri, size: ready.size });
	} catch (error) {
		setPhase({ status: "error", release: ready.release, failure: updateFailureOf(error) });
	} finally {
		activeInstall = false;
	}
}

/** Refetches the shared update check without mounting another instance of the hook. */
export function refetchAppUpdate(): void {
	detach(queryClient.refetchQueries({ queryKey: ["app-update"] }));
}

export interface AppUpdateState {
	installedVersion: string;
	release: AppRelease | undefined;
	update: AppRelease | undefined;
	phase: UpdatePhase;
	isLoading: boolean;
	isError: boolean;
	refetch: () => void;
	dismiss: () => void;
	download: () => void;
	install: () => void;
	cancelDownload: () => void;
}

export function useAppUpdate(): AppUpdateState {
	const installedVersion = installedAppVersion();
	const dismissedVersion = useUpdateStore((state) => state.dismissedVersion);
	const dismissedLoaded = useUpdateStore((state) => state.dismissedLoaded);
	const setDismissedVersion = useUpdateStore((state) => state.setDismissedVersion);
	const phase = useUpdateStore((state) => state.phase);
	const setPhase = useUpdateStore((state) => state.setPhase);

	const latest = useQuery({
		queryKey: ["app-update", APP_PLATFORM, installedVersion],
		queryFn: async (): Promise<AppRelease | null> => toAppRelease(await fetchLatestRelease(), APP_PLATFORM),
		staleTime: UPDATE_CHECK_STALE_TIME_MS,
		retry: retryQueryWhileOnline,
		enabled: Platform.OS === "android",
	});

	useEffect(() => {
		if (useUpdateStore.getState().dismissedLoaded) return noop;
		let active = true;
		const loadDismissed = async (): Promise<void> => {
			const stored = await readDismissedVersion();
			if (!active) return;
			setDismissedVersion(stored);
		};
		detach(loadDismissed());
		return () => {
			active = false;
		};
	}, [setDismissedVersion]);

	const release = latest.data ?? undefined;
	const targetRelease = release !== undefined && isUpdateAvailable(release, installedVersion) ? release : undefined;
	const update = selectAvailableUpdate(targetRelease, dismissedVersion, dismissedLoaded);

	useEffect(() => {
		if (targetRelease === undefined) {
			if (!latest.isSuccess) return;
			if (phase.status !== "idle") setPhase({ status: "idle" });
			clearDownloadedUpdates();
			return;
		}
		if (phase.status === "idle") {
			const file = existingUpdateFile(targetRelease);
			setPhase(
				file === undefined
					? { status: "available", release: targetRelease }
					: { status: "ready", release: targetRelease, fileUri: file.uri, size: file.size },
			);
			return;
		}
		if (phase.status === "available" || phase.status === "error") {
			if (phase.release?.version !== targetRelease.version) setPhase({ status: "available", release: targetRelease });
			return;
		}
		if (phase.status === "ready" && phase.release.version !== targetRelease.version) {
			setPhase({ status: "available", release: targetRelease });
		}
	}, [latest.isSuccess, phase, setPhase, targetRelease]);

	const dismiss = useCallback(() => {
		if (update === undefined) return;
		setDismissedVersion(update.version);
		detach(store.set(DISMISSED_UPDATE_KEY, update.version));
	}, [setDismissedVersion, update]);

	const refetch = useCallback(() => {
		detach(latest.refetch());
	}, [latest]);

	const download = useCallback(() => {
		if (targetRelease === undefined || activeDownload !== undefined) return;
		const existing = existingUpdateFile(targetRelease);
		if (existing !== undefined) {
			setPhase({ status: "ready", release: targetRelease, fileUri: existing.uri, size: existing.size });
			return;
		}
		const controller = new AbortController();
		activeDownload = controller;
		setPhase({ status: "downloading", release: targetRelease, bytesWritten: 0, totalBytes: targetRelease.apkSize ?? 0 });
		detach(runDownload(targetRelease, controller, setPhase));
	}, [setPhase, targetRelease]);

	const install = useCallback(() => {
		// Synchronous gate: the rendered phase lags a fast second tap (mirrors activeDownload).
		if (activeInstall || phase.status !== "ready") return;
		activeInstall = true;
		const ready = phase;
		setPhase({ status: "installing", release: ready.release, fileUri: ready.fileUri, size: ready.size });
		detach(runInstall(ready, setPhase));
	}, [phase, setPhase]);

	useEffect(() => {
		if (phase.status !== "installing") return noop;
		const { release: installingRelease, fileUri, size } = phase;
		const subscription = AppState.addEventListener("change", (state) => {
			if (state === "active") setPhase({ status: "ready", release: installingRelease, fileUri, size });
		});
		return () => subscription.remove();
	}, [phase, setPhase]);

	const cancelDownload = useCallback(() => {
		activeDownload?.abort();
	}, []);

	return {
		installedVersion,
		release,
		update,
		phase,
		isLoading: latest.isPending && latest.fetchStatus !== "idle",
		isError: latest.isError,
		refetch,
		dismiss,
		download,
		install,
		cancelDownload,
	};
}
