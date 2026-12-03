import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import CloudDownload from "lucide-react-native/icons/cloud-download";
import Download from "lucide-react-native/icons/download";
import Play from "lucide-react-native/icons/play";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { showToast } from "@/components/ui/toast-store";
import { isSavedOffline, removeOfflineCopy, saveJobOffline } from "@/features/downloads/offline-files";
import { t } from "@/i18n/messages";
import { withCleanup } from "@/lib/async";
import { detach } from "@/lib/detach";
import { iconSize, layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	content: {
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.xxl,
		gap: spacing.md,
	},
	card: {
		padding: spacing.lg,
		borderRadius: radius.lg,
		gap: spacing.sm,
	},
	actions: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: spacing.sm,
	},
	action: {
		flexGrow: 1,
	},
});

const DOWNLOAD_POLL_INTERVAL_MS = 5000;

function isJobInProgress(job: { status: string }): boolean {
	return job.status === "pending" || job.status === "processing";
}

function refreshDownloads(): void {
	detach(queryClient.invalidateQueries({ queryKey: queryKeys.downloads }));
}

function jobSummary(job: { quality: string; status: string; progressPercent: number }, saved: boolean): string {
	const inProgress = isJobInProgress(job);
	const parts = [job.quality, statusLabel(job.status)];
	if (inProgress) parts.push(`${Math.round(job.progressPercent)}%`);
	if (saved) parts.push(t().downloadsSaved());
	return parts.join(" · ");
}

function statusLabel(status: string): string {
	if (status === "pending") return t().downloadsStatusPending();
	if (status === "processing") return t().downloadsStatusProcessing();
	if (status === "completed") return t().downloadsStatusCompleted();
	if (status === "failed") return t().downloadsStatusFailed();
	if (status === "cancelled") return t().downloadsStatusCancelled();
	return status;
}

export default function DownloadsScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const [busyJobId, setBusyJobId] = useState<string | null>(null);
	const [localVersion, setLocalVersion] = useState(0);
	const [removeJobId, setRemoveJobId] = useState<string | null>(null);
	const query = useQuery({
		queryKey: queryKeys.downloads,
		queryFn: () => reelvault.downloads.list({}),
		refetchInterval: (state) => (state.state.data?.data.some(isJobInProgress) ? DOWNLOAD_POLL_INTERVAL_MS : false),
	});
	const jobs = query.data?.data ?? [];

	const serverAction = useMutation({
		mutationFn: async ({ jobId, action }: { jobId: string; action: "cancel" | "retry" | "remove" }) => {
			if (action === "cancel") await reelvault.downloads.cancel(jobId);
			if (action === "retry") await reelvault.downloads.retry(jobId);
			if (action === "remove") await reelvault.downloads.remove(jobId);
		},
		onSuccess: refreshDownloads,
		onError: () => showToast(t().errorGeneric(), "error"),
	});

	const saveToPhone = (jobId: string): Promise<void> => {
		setBusyJobId(jobId);
		return withCleanup(
			async () => {
				try {
					await saveJobOffline(jobId);
					showToast(t().downloadsSavedToast(), "info");
					setLocalVersion((version) => version + 1);
				} catch {
					showToast(t().errorGeneric(), "error");
				}
			},
			() => setBusyJobId(null),
		);
	};

	const removeFromPhone = (jobId: string): void => {
		removeOfflineCopy(jobId);
		setLocalVersion((version) => version + 1);
	};

	return (
		<Screen scroll>
			<AppBar title={t().downloadsTitle()} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError}
				onRetry={() => detach(query.refetch())}
				empty={jobs.length === 0}
				icon={CloudDownload}
				emptyTitle={t().downloadsEmpty()}
				emptyMessage={t().downloadsEmptyHint()}
				skeleton={<SkeletonGrid rows={2} />}
			>
				<View style={styles.content} key={localVersion}>
					{jobs.map((job) => {
						const saved = isSavedOffline(job.id);
						const inProgress = isJobInProgress(job);
						const busy = busyJobId === job.id || serverAction.isPending;
						return (
							<View key={job.id} style={[styles.card, { backgroundColor: colors.surface }]}>
								<AppText variant="heading" numberOfLines={2}>
									{job.fileName ?? job.mediaFileId}
								</AppText>
								<AppText variant="caption">{jobSummary(job, saved)}</AppText>
								<View style={styles.actions}>
									{job.status === "completed" && !saved ? (
										<AppButton
											label={t().downloadsSave()}
											variant="primary"
											icon={<Download size={iconSize.md} color={colors.onAccent} />}
											loading={busyJobId === job.id}
											disabled={busy}
											style={styles.action}
											onPress={() => detach(saveToPhone(job.id))}
										/>
									) : null}
									{saved ? (
										<AppButton
											label={t().offlinePlay()}
											variant="primary"
											icon={<Play size={iconSize.md} color={colors.onAccent} />}
											disabled={busy}
											style={styles.action}
											onPress={() => router.push({ pathname: "/offline-player", params: { jobId: job.id } })}
										/>
									) : null}
									{saved ? (
										<AppButton
											label={t().downloadsRemoveLocal()}
											variant="ghost"
											disabled={busy}
											style={styles.action}
											onPress={() => removeFromPhone(job.id)}
										/>
									) : null}
									{job.status === "failed" ? (
										<AppButton
											label={t().downloadsRetry()}
											variant="tonal"
											disabled={busy}
											style={styles.action}
											onPress={() => serverAction.mutate({ jobId: job.id, action: "retry" })}
										/>
									) : null}
									{inProgress ? (
										<AppButton
											label={t().downloadsCancel()}
											variant="ghost"
											disabled={busy}
											style={styles.action}
											onPress={() => serverAction.mutate({ jobId: job.id, action: "cancel" })}
										/>
									) : null}
									<AppButton
										label={t().downloadsRemoveServer()}
										variant="danger"
										disabled={busy}
										style={styles.action}
										onPress={() => setRemoveJobId(job.id)}
									/>
								</View>
							</View>
						);
					})}
				</View>
			</QueryState>
			<ConfirmDialog
				visible={removeJobId !== null}
				title={t().downloadsRemoveServerTitle()}
				message={t().downloadsRemoveServerMessage()}
				confirmLabel={t().downloadsRemoveServer()}
				cancelLabel={t().confirmCancel()}
				destructive
				onConfirm={() => {
					if (removeJobId !== null) serverAction.mutate({ jobId: removeJobId, action: "remove" });
					setRemoveJobId(null);
				}}
				onCancel={() => setRemoveJobId(null)}
			/>
		</Screen>
	);
}
