import { useQuery } from "@tanstack/react-query";
import { File } from "expo-file-system";
import { useCallback, useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { LocalKvPersistentStore } from "@/client/local-kv";
import { notifyUpdateReady } from "@/features/notifications/device/notifications";
import { detach } from "@/lib/detach";
import { noop } from "@/lib/noop";
import { DISMISSED_UPDATE_KEY, UPDATE_CHECK_STALE_TIME_MS } from "./constants";
import { clearDownloadedUpdates, downloadUpdateAsync, existingUpdateFile, verifyUpdateAsync } from "./download";
import { updateFailureOf } from "./errors";
import { installApkAsync } from "./install";
import { installedAppVersion } from "./installed-version";
import { APP_PLATFORM } from "./platform";
import { type AppRelease, fetchLatestRelease, isUpdateAvailable, toAppRelease } from "./release";
import { type UpdatePhase, useUpdateStore } from "./update-store";

const store = new LocalKvPersistentStore();

let activeDownload: AbortController | undefined;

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
	const [dismissedVersion, setDismissedVersion] = useState<string | undefined>();
	const [dismissedLoaded, setDismissedLoaded] = useState(false);
	const phase = useUpdateStore((state) => state.phase);
	const setPhase = useUpdateStore((state) => state.setPhase);

	const latest = useQuery({
		queryKey: ["app-update", APP_PLATFORM, installedVersion],
		queryFn: async (): Promise<AppRelease | null> => toAppRelease(await fetchLatestRelease(), APP_PLATFORM),
		staleTime: UPDATE_CHECK_STALE_TIME_MS,
		retry: 1,
		enabled: Platform.OS === "android",
	});

	useEffect(() => {
		let active = true;
		const loadDismissed = async (): Promise<void> => {
			try {
				const stored = await store.get(DISMISSED_UPDATE_KEY);
				if (active) setDismissedVersion(stored);
			} catch {
				noop();
			} finally {
				if (active) setDismissedLoaded(true);
			}
		};
		detach(loadDismissed());
		return () => {
			active = false;
		};
	}, []);

	const release = latest.data ?? undefined;
	const targetRelease = release !== undefined && isUpdateAvailable(release, installedVersion) ? release : undefined;
	const update = dismissedLoaded && targetRelease !== undefined && targetRelease.version !== dismissedVersion ? targetRelease : undefined;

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
		const totalBytes = targetRelease.apkSize ?? 0;
		setPhase({ status: "downloading", release: targetRelease, bytesWritten: 0, totalBytes });
		detach(
			(async () => {
				try {
					const file = await downloadUpdateAsync(targetRelease, {
						signal: controller.signal,
						onProgress: (progress) => {
							setPhase({
								status: "downloading",
								release: targetRelease,
								bytesWritten: progress.bytesWritten,
								totalBytes: progress.totalBytes > 0 ? progress.totalBytes : totalBytes,
							});
						},
					});
					setPhase({ status: "verifying", release: targetRelease, totalBytes: file.size });
					await verifyUpdateAsync(file, targetRelease);
					setPhase({ status: "ready", release: targetRelease, fileUri: file.uri, size: file.size });
					if (AppState.currentState !== "active") detach(notifyUpdateReady(targetRelease.version));
				} catch (error) {
					if (controller.signal.aborted) {
						setPhase({ status: "available", release: targetRelease });
					} else {
						setPhase({ status: "error", release: targetRelease, failure: updateFailureOf(error) });
					}
				} finally {
					activeDownload = undefined;
				}
			})(),
		);
	}, [setPhase, targetRelease]);

	const install = useCallback(() => {
		if (phase.status !== "ready") return;
		const ready = phase;
		setPhase({ status: "installing", release: ready.release, fileUri: ready.fileUri, size: ready.size });
		detach(
			(async () => {
				try {
					const file = new File(ready.fileUri);
					if (!file.exists) {
						setPhase({ status: "available", release: ready.release });
						return;
					}
					await verifyUpdateAsync(file, ready.release);
					await installApkAsync(file);
					setPhase({ status: "ready", release: ready.release, fileUri: ready.fileUri, size: ready.size });
				} catch (error) {
					setPhase({ status: "error", release: ready.release, failure: updateFailureOf(error) });
				}
			})(),
		);
	}, [phase, setPhase]);

	useEffect(() => {
		const installing = phase.status === "installing" ? phase : undefined;
		const subscription =
			installing === undefined
				? undefined
				: AppState.addEventListener("change", (state) => {
						if (state === "active") {
							setPhase({ status: "ready", release: installing.release, fileUri: installing.fileUri, size: installing.size });
						}
					});
		return () => subscription?.remove();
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
