import { useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";
import { LocalKvPersistentStore } from "@/client/local-kv";
import { isTvBuild } from "@/lib/build-variant";
import { detach } from "@/lib/detach";
import { noop } from "@/lib/noop";
import { type AppPlatform, type AppRelease, fetchLatestRelease, isUpdateAvailable, toAppRelease } from "./release";

const PLATFORM: AppPlatform = isTvBuild ? "android-tv" : "android";
const DISMISSED_KEY = "app-update.dismissed";
const STALE_TIME = 21_600_000;

const store = new LocalKvPersistentStore();

export function useAppUpdate(): {
	installedVersion: string;
	release: AppRelease | undefined;
	update: AppRelease | undefined;
	isLoading: boolean;
	isError: boolean;
	refetch: () => void;
	dismiss: () => void;
} {
	const installedVersion = Constants.expoConfig?.version ?? "0.0.0";
	const [dismissedVersion, setDismissedVersion] = useState<string | undefined>();

	const latest = useQuery({
		queryKey: ["app-update", PLATFORM, installedVersion],
		queryFn: async (): Promise<AppRelease | null> => toAppRelease(await fetchLatestRelease(), PLATFORM),
		staleTime: STALE_TIME,
		retry: 1,
		enabled: Platform.OS === "android",
	});

	useEffect(() => {
		let active = true;
		const loadDismissed = async (): Promise<void> => {
			try {
				const stored = await store.get(DISMISSED_KEY);
				if (active) setDismissedVersion(stored);
			} catch {
				noop();
			}
		};
		detach(loadDismissed());
		return () => {
			active = false;
		};
	}, []);

	const release = latest.data ?? undefined;
	const update =
		release !== undefined && isUpdateAvailable(release, installedVersion) && release.version !== dismissedVersion ? release : undefined;

	const dismiss = useCallback(() => {
		if (update === undefined) return;
		setDismissedVersion(update.version);
		detach(store.set(DISMISSED_KEY, update.version));
	}, [update]);

	const refetch = useCallback(() => {
		detach(latest.refetch());
	}, [latest]);

	return {
		installedVersion,
		release,
		update,
		isLoading: latest.isPending && latest.fetchStatus !== "idle",
		isError: latest.isError,
		refetch,
		dismiss,
	};
}
