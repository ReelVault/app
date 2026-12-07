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
import { Row } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
import { showToast } from "@/components/ui/toast-store";
import { downloadsView } from "@/features/downloads/downloads-view";
import {
	isSavedOffline,
	listOfflineCopies,
	OFFLINE_COPIES_QUERY_KEY,
	removeOfflineCopy,
	saveJobOffline,
} from "@/features/downloads/offline-files";
import type { OfflineCopy } from "@/features/downloads/offline-index";
import { useAcknowledgeDownloadNotifications } from "@/features/notifications/hooks";
import { useOnline } from "@/features/session/use-online";
import { t } from "@/i18n/messages";
import { withCleanup } from "@/lib/async";
import { detach } from "@/lib/detach";
import { iconSize, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	content: {
		paddingBottom: spacing.xxl,
	},
	card: {
		padding: spacing.lg,
		borderRadius: radius.lg,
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

function refreshOfflineCopies(): void {
	detach(queryClient.invalidateQueries({ queryKey: OFFLINE_COPIES_QUERY_KEY }));
}

function offlineCopyOf(job: { id: string; fileName?: string | null; mediaFileId: string; quality: string }): OfflineCopy {
	return { jobId: job.id, title: job.fileName ?? job.mediaFileId, quality: job.quality };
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
	const online = useOnline();
	useAcknowledgeDownloadNotifications();
	const [busyJobId, setBusyJobId] = useState<string | null>(null);
	const [localVersion, setLocalVersion] = useState(0);
	const [removeJobId, setRemoveJobId] = useState<string | null>(null);
	const [removeLocalJobId, setRemoveLocalJobId] = useState<string | null>(null);
	const query = useQuery({
		queryKey: queryKeys.downloads,
		queryFn: () => reelvault.downloads.list({}),
		refetchInterval: (state) => (state.state.data?.data.some(isJobInProgress) ? DOWNLOAD_POLL_INTERVAL_MS : false),
	});
	const offlineCopies = useQuery({
		queryKey: OFFLINE_COPIES_QUERY_KEY,
		queryFn: listOfflineCopies,
	});
	const jobs = query.data?.data ?? [];
	const copies = offlineCopies.data ?? [];
	const view = downloadsView({ online, queryFailed: query.isError, failure: query.error, copyCount: copies.length });

	const serverAction = useMutation({
		mutationFn: async ({ jobId, action }: { jobId: string; action: "cancel" | "retry" | "remove" }) => {
			if (action === "cancel") await reelvault.downloads.cancel(jobId);
			if (action === "retry") await reelvault.downloads.retry(jobId);
			if (action === "remove") await reelvault.downloads.remove(jobId);
		},
		onSuccess: refreshDownloads,
		onError: () => showToast(t().errorGeneric(), "error"),
	});

	const saveToPhone = (copy: OfflineCopy): Promise<void> => {
		setBusyJobId(copy.jobId);
		return withCleanup(
			async () => {
				try {
					await saveJobOffline(copy);
					showToast(t().downloadsSavedToast(), "info");
					setLocalVersion((version) => version + 1);
					refreshOfflineCopies();
				} catch {
					showToast(t().errorGeneric(), "error");
				}
			},
			() => setBusyJobId(null),
		);
	};

	const removeFromPhone = (jobId: string): void => {
		detach(
			(async () => {
				await removeOfflineCopy(jobId);
				setLocalVersion((version) => version + 1);
				refreshOfflineCopies();
			})(),
		);
	};

	return (
		<Screen scroll>
			<AppBar title={t().downloadsTitle()} onBack={() => router.back()} />
			{view === "saved-copies" ? (
				<Stack gap="md" style={styles.content}>
					<AppText variant="caption">{t().errorOffline()}</AppText>
					<AppButton label={t().retryButton()} variant="tonal" onPress={() => detach(query.refetch())} />
					<AppText variant="heading">{t().downloadsOfflineTitle()}</AppText>
					{copies.map((copy) => (
						<View key={copy.jobId} style={[styles.card, { backgroundColor: colors.surface }]}>
							<AppText variant="heading" numberOfLines={2}>
								{copy.title}
							</AppText>
							<AppText variant="caption">{copy.quality}</AppText>
							<Row gap="sm" wrap>
								<AppButton
									label={t().offlinePlay()}
									variant="primary"
									icon={<Play size={iconSize.md} color={colors.onAccent} />}
									style={styles.action}
									onPress={() => router.push({ pathname: "/offline-player", params: { jobId: copy.jobId } })}
								/>
								<AppButton
									label={t().downloadsRemoveLocal()}
									variant="ghost"
									style={styles.action}
									onPress={() => setRemoveLocalJobId(copy.jobId)}
								/>
							</Row>
						</View>
					))}
				</Stack>
			) : (
				<QueryState
					loading={query.isLoading}
					failed={view === "error"}
					onRetry={() => detach(query.refetch())}
					empty={jobs.length === 0}
					icon={CloudDownload}
					emptyTitle={t().downloadsEmpty()}
					emptyMessage={t().downloadsEmptyHint()}
					skeleton={<SkeletonGrid rows={2} />}
				>
					<Stack gap="md" style={styles.content} key={localVersion}>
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
									<Row gap="sm" wrap>
										{job.status === "completed" && !saved ? (
											<AppButton
												label={t().downloadsSave()}
												variant="primary"
												icon={<Download size={iconSize.md} color={colors.onAccent} />}
												loading={busyJobId === job.id}
												disabled={busy}
												style={styles.action}
												onPress={() => detach(saveToPhone(offlineCopyOf(job)))}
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
												onPress={() => setRemoveLocalJobId(job.id)}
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
									</Row>
								</View>
							);
						})}
					</Stack>
				</QueryState>
			)}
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
			<ConfirmDialog
				visible={removeLocalJobId !== null}
				title={t().downloadsRemoveLocalTitle()}
				message={t().downloadsRemoveLocalMessage()}
				confirmLabel={t().downloadsRemoveLocal()}
				cancelLabel={t().confirmCancel()}
				destructive
				onConfirm={() => {
					if (removeLocalJobId !== null) removeFromPhone(removeLocalJobId);
					setRemoveLocalJobId(null);
				}}
				onCancel={() => setRemoveLocalJobId(null)}
			/>
		</Screen>
	);
}
