import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import CloudDownload from "lucide-react-native/icons/cloud-download";
import Download from "lucide-react-native/icons/download";
import Play from "lucide-react-native/icons/play";
import { type ReactNode, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { queryClient } from "@/common/api/queries/query-client";
import { loadNextPage } from "@/common/features/browse/infinite-list";
import { jobActions, jobSummary } from "@/common/features/downloads/download-logic";
import {
	copiesWithoutServerRows,
	downloadsCopySections,
	downloadsStaleErrorVisible,
	downloadsView,
	savedJobIds,
} from "@/common/features/downloads/downloads-view";
import {
	listOfflineCopies,
	OFFLINE_COPIES_QUERY_KEY,
	OfflineSaveAlreadyActiveError,
	OfflineSaveCancelledError,
	removeOfflineCopy,
	saveJobOffline,
} from "@/common/features/downloads/offline-files";
import type { OfflineCopy } from "@/common/features/downloads/offline-index";
import { cancelOfflineSave, useOfflineSaveStore } from "@/common/features/downloads/offline-save-jobs";
import { useDownloadsScreenCore } from "@/common/features/downloads/use-downloads";
import { useOnline } from "@/common/features/session/use-online";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { ConfirmDialog } from "@/platforms/phone/ui/confirm-dialog";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, radius, spacing } from "@/platforms/phone/ui/tokens";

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

function refreshOfflineCopies(): void {
	detach(queryClient.invalidateQueries({ queryKey: OFFLINE_COPIES_QUERY_KEY }));
}

async function removeFromPhone(jobId: string): Promise<void> {
	try {
		await removeOfflineCopy(jobId);
		refreshOfflineCopies();
	} catch {
		showToast(t().errorGeneric(), "error");
	}
}

function offlineCopyOf(job: { id: string; fileName?: string | null; mediaFileId: string; quality: string }): OfflineCopy {
	return { jobId: job.id, title: job.fileName ?? job.mediaFileId, quality: job.quality, mediaFileId: job.mediaFileId };
}

function savedCopyLocally(job: { id: string; fileName?: string | null; mediaFileId: string; quality: string }): Promise<void> {
	return saveJobOffline(offlineCopyOf(job)).then(
		() => {
			showToast(t().downloadsSavedToast(), "info");
			refreshOfflineCopies();
		},
		(error: unknown) => {
			if (!(error instanceof OfflineSaveCancelledError || error instanceof OfflineSaveAlreadyActiveError)) {
				showToast(t().errorGeneric(), "error");
			}
		},
	);
}

function OfflineCopyCard({ copy, onPlay, onRemove }: { copy: OfflineCopy; onPlay: () => void; onRemove: () => void }) {
	const { colors } = useTheme();
	return (
		<View style={[styles.card, { backgroundColor: colors.surface }]}>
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
					onPress={onPlay}
				/>
				<AppButton label={t().downloadsRemoveLocal()} variant="ghost" style={styles.action} onPress={onRemove} />
			</Row>
		</View>
	);
}

export default function DownloadsScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const online = useOnline();
	const saveTasks = useOfflineSaveStore((state) => state.tasks);
	const [removeLocalJobId, setRemoveLocalJobId] = useState<string | null>(null);
	const { query, jobs, runServerAction, busyJobId, removeJobId, requestRemove, confirmRemove, cancelRemove } = useDownloadsScreenCore();
	const offlineCopies = useQuery({
		queryKey: OFFLINE_COPIES_QUERY_KEY,
		queryFn: listOfflineCopies,
	});
	const copies = offlineCopies.data ?? [];
	const savedIds = useMemo(() => savedJobIds(offlineCopies.data ?? []), [offlineCopies.data]);
	const orphanCopies = copiesWithoutServerRows(copies, jobs);
	const view = downloadsView({
		online,
		queryFailed: query.isError,
		failure: query.error,
		copyCount: copies.length,
		copiesLoading: offlineCopies.isLoading,
		copiesFailed: offlineCopies.isError,
		jobCount: jobs.length,
	});
	const copySections = downloadsCopySections({
		view,
		jobCount: jobs.length,
		orphanCopyCount: orphanCopies.length,
		copiesFailed: offlineCopies.isError,
	});
	const staleError = downloadsStaleErrorVisible({
		queryFailed: query.isError,
		jobCount: jobs.length,
		isFetchingNextPage: query.isFetchingNextPage,
	});
	const playCopy = (jobId: string): void => router.push({ pathname: "/offline-player", params: { jobId } });

	return (
		<Screen scroll>
			<AppBar title={t().downloadsTitle()} onBack={() => router.back()} />
			{view === "saved-loading" ? (
				<Stack gap="md" style={styles.content}>
					<SkeletonGrid rows={2} />
				</Stack>
			) : null}
			{view === "saved-copies" ? (
				<Stack gap="md" style={styles.content}>
					<AppText variant="caption">{t().errorOffline()}</AppText>
					<AppButton label={t().retryButton()} variant="tonal" onPress={() => detach(query.refetch())} />
					<AppText variant="heading">{t().downloadsOfflineTitle()}</AppText>
					{copies.map((copy) => (
						<OfflineCopyCard
							key={copy.jobId}
							copy={copy}
							onPlay={() => playCopy(copy.jobId)}
							onRemove={() => setRemoveLocalJobId(copy.jobId)}
						/>
					))}
				</Stack>
			) : null}
			{view === "saved-error" ? (
				<Stack gap="md" style={styles.content}>
					<AppText variant="caption">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="tonal" onPress={refreshOfflineCopies} />
				</Stack>
			) : null}
			{view === "error" || view === "list" ? (
				<Stack gap="md" style={styles.content}>
					{copySections.showCopiesError ? (
						<>
							<AppText variant="caption">{t().errorGeneric()}</AppText>
							<AppButton label={t().retryButton()} variant="ghost" onPress={refreshOfflineCopies} />
						</>
					) : null}
					<QueryState
						loading={query.isLoading}
						failed={view === "error"}
						onRetry={() => detach(query.refetch())}
						empty={copySections.isEmpty}
						icon={CloudDownload}
						emptyTitle={t().downloadsEmpty()}
						emptyMessage={t().downloadsEmptyHint()}
						skeleton={<SkeletonGrid rows={2} />}
					>
						{jobs.map((job) => {
							const saved = offlineCopies.isLoading || offlineCopies.isError ? undefined : savedIds.has(job.id);
							const actions = jobActions(job, { surface: "phone", saved });
							const saveTask = saveTasks[job.id];
							const busy = saveTask !== undefined || busyJobId === job.id;
							let saveAction: ReactNode = null;
							if (saveTask !== undefined) {
								saveAction = (
									<>
										<AppText variant="caption" style={styles.action}>
											{t().downloadsSaving(saveTask.percent)}
										</AppText>
										<AppButton
											label={t().downloadsCancel()}
											variant="ghost"
											style={styles.action}
											onPress={() => cancelOfflineSave(job.id)}
										/>
									</>
								);
							} else if (actions.saveToPhone) {
								saveAction = (
									<AppButton
										label={t().downloadsSave()}
										variant="primary"
										icon={<Download size={iconSize.md} color={colors.onAccent} />}
										disabled={busy}
										style={styles.action}
										onPress={() => detach(savedCopyLocally(job))}
									/>
								);
							}
							return (
								<View key={job.id} style={[styles.card, { backgroundColor: colors.surface }]}>
									<AppText variant="heading" numberOfLines={2}>
										{job.fileName ?? job.mediaFileId}
									</AppText>
									<AppText variant="caption">{jobSummary(job, { surface: "phone", saved })}</AppText>
									<Row gap="sm" wrap>
										{saveAction}
										{actions.playOffline ? (
											<AppButton
												label={t().offlinePlay()}
												variant="primary"
												icon={<Play size={iconSize.md} color={colors.onAccent} />}
												disabled={busy}
												style={styles.action}
												onPress={() => router.push({ pathname: "/offline-player", params: { jobId: job.id } })}
											/>
										) : null}
										{actions.removeLocal ? (
											<AppButton
												label={t().downloadsRemoveLocal()}
												variant="ghost"
												disabled={busy}
												style={styles.action}
												onPress={() => setRemoveLocalJobId(job.id)}
											/>
										) : null}
										{actions.retry ? (
											<AppButton
												label={t().downloadsRetry()}
												variant="tonal"
												disabled={busy}
												style={styles.action}
												onPress={() => runServerAction(job.id, "retry")}
											/>
										) : null}
										{actions.cancel ? (
											<AppButton
												label={t().downloadsCancel()}
												variant="ghost"
												disabled={busy}
												style={styles.action}
												onPress={() => runServerAction(job.id, "cancel")}
											/>
										) : null}
										{actions.removeFromServer ? (
											<AppButton
												label={t().downloadsRemoveServer()}
												variant="danger"
												disabled={busy}
												style={styles.action}
												onPress={() => requestRemove(job.id)}
											/>
										) : null}
									</Row>
								</View>
							);
						})}
						{staleError ? (
							<>
								<AppText variant="caption">{t().errorGeneric()}</AppText>
								<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(query.refetch())} />
							</>
						) : null}
						{!staleError && query.hasNextPage ? (
							<AppButton
								label={t().searchLoadMore()}
								variant="ghost"
								loading={query.isFetchingNextPage}
								disabled={query.isFetchingNextPage}
								onPress={() => loadNextPage(query)}
							/>
						) : null}
					</QueryState>
					{copySections.showOrphanCopies ? (
						<>
							<AppText variant="heading">{t().downloadsOfflineTitle()}</AppText>
							{orphanCopies.map((copy) => (
								<OfflineCopyCard
									key={copy.jobId}
									copy={copy}
									onPlay={() => playCopy(copy.jobId)}
									onRemove={() => setRemoveLocalJobId(copy.jobId)}
								/>
							))}
						</>
					) : null}
				</Stack>
			) : null}
			<ConfirmDialog
				visible={removeJobId !== null}
				title={t().downloadsRemoveServerTitle()}
				message={t().downloadsRemoveServerMessage()}
				confirmLabel={t().downloadsRemoveServer()}
				cancelLabel={t().confirmCancel()}
				destructive
				onConfirm={confirmRemove}
				onCancel={cancelRemove}
			/>
			<ConfirmDialog
				visible={removeLocalJobId !== null}
				title={t().downloadsRemoveLocalTitle()}
				message={t().downloadsRemoveLocalMessage()}
				confirmLabel={t().downloadsRemoveLocal()}
				cancelLabel={t().confirmCancel()}
				destructive
				onConfirm={() => {
					if (removeLocalJobId !== null) {
						const jobId = removeLocalJobId;
						detach(
							(async () => {
								await removeFromPhone(jobId);
								setRemoveLocalJobId(null);
							})(),
						);
					}
				}}
				onCancel={() => setRemoveLocalJobId(null)}
			/>
		</Screen>
	);
}
