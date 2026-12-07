import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import Play from "lucide-react-native/icons/play";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { showToast } from "@/components/ui/toast-store";
import { useAcknowledgeDownloadNotifications } from "@/features/notifications/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvPage } from "@/tv/ui/tv-page";
import { TvConfirmPanel } from "@/tv/ui/tv-panels";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

type DownloadJob = Awaited<ReturnType<typeof reelvault.downloads.list>>["data"][number];
type JobAction = "cancel" | "retry" | "remove";

const LIST_WIDTH = 760;
const DOWNLOAD_POLL_INTERVAL_MS = 5000;
const BYTE_UNIT_LABELS = ["B", "KB", "MB", "GB", "TB"] as const;
const BYTES_PER_UNIT = 1024;

function isJobInProgress(job: { status: string }): boolean {
	return job.status === "pending" || job.status === "processing";
}

function statusLabel(status: string): string {
	if (status === "pending") return t().downloadsStatusPending();
	if (status === "processing") return t().downloadsStatusProcessing();
	if (status === "completed") return t().downloadsStatusCompleted();
	if (status === "failed") return t().downloadsStatusFailed();
	if (status === "cancelled") return t().downloadsStatusCancelled();
	return status;
}

function formatBytes(bytes: number): string {
	let value = bytes;
	let unit = 0;
	while (value >= BYTES_PER_UNIT && unit < BYTE_UNIT_LABELS.length - 1) {
		value /= BYTES_PER_UNIT;
		unit += 1;
	}
	return `${value.toFixed(unit === 0 ? 0 : 1)} ${BYTE_UNIT_LABELS[unit]}`;
}

function jobSummary(job: DownloadJob): string {
	const parts = [job.quality, statusLabel(job.status)];
	if (isJobInProgress(job)) parts.push(`${Math.round(job.progressPercent)}%`);
	if (job.sizeBytes !== null) parts.push(formatBytes(job.sizeBytes));
	return parts.join(" · ");
}

function ProgressBar({ percent }: { percent: number }) {
	const clamped = Math.min(100, Math.max(0, percent));
	return (
		<View style={{ height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: tvColors.surfaceElevated }}>
			<View style={{ height: "100%", width: `${clamped}%`, backgroundColor: tvColors.accent }} />
		</View>
	);
}

interface JobCardProps {
	job: DownloadJob;
	busy: boolean;
	onPlay: () => void;
	onRetry: () => void;
	onCancel: () => void;
	onRemove: () => void;
}

function JobCard({ job, busy, onPlay, onRetry, onCancel, onRemove }: JobCardProps) {
	const inProgress = isJobInProgress(job);
	return (
		<View style={{ gap: 10, padding: 20, borderRadius: tvMetrics.radiusLg, backgroundColor: tvColors.surface }}>
			<TvText variant="label" numberOfLines={2}>
				{job.fileName ?? job.mediaFileId}
			</TvText>
			<TvText variant="caption">{jobSummary(job)}</TvText>
			{inProgress ? <ProgressBar percent={job.progressPercent} /> : null}
			<View style={{ flexDirection: "row", flexWrap: "wrap", gap: tvMetrics.gap }}>
				{job.status === "completed" ? <TvButton primary label={t().detailsPlay()} icon={Play} disabled={busy} onPress={onPlay} /> : null}
				{job.status === "failed" ? <TvButton label={t().downloadsRetry()} disabled={busy} onPress={onRetry} /> : null}
				{inProgress ? <TvButton label={t().downloadsCancel()} disabled={busy} onPress={onCancel} /> : null}
				<TvButton label={t().downloadsRemoveServer()} disabled={busy} onPress={onRemove} />
			</View>
		</View>
	);
}

function refreshDownloads(): void {
	detach(queryClient.invalidateQueries({ queryKey: queryKeys.downloads }));
}

export default function TvDownloadsScreen() {
	const router = useRouter();
	useAcknowledgeDownloadNotifications();
	const [removeJobId, setRemoveJobId] = useState<string | null>(null);
	const query = useQuery({
		queryKey: queryKeys.downloads,
		queryFn: () => reelvault.downloads.list({}),
		refetchInterval: (state) => (state.state.data?.data.some(isJobInProgress) ? DOWNLOAD_POLL_INTERVAL_MS : false),
	});
	const jobs = query.data?.data ?? [];

	const serverAction = useMutation({
		mutationFn: async ({ jobId, action }: { jobId: string; action: JobAction }) => {
			if (action === "cancel") await reelvault.downloads.cancel(jobId);
			if (action === "retry") await reelvault.downloads.retry(jobId);
			if (action === "remove") await reelvault.downloads.remove(jobId);
		},
		onSuccess: refreshDownloads,
		onError: () => showToast(t().errorGeneric(), "error"),
	});

	const renderList = () => {
		if (query.isLoading) return <TvText variant="body">{t().loadingGeneric()}</TvText>;
		if (query.isError) {
			return (
				<View style={{ gap: 12, alignItems: "flex-start" }}>
					<TvText variant="body">{t().errorGeneric()}</TvText>
					<TvButton primary label={t().retryButton()} onPress={() => detach(query.refetch())} />
				</View>
			);
		}
		if (jobs.length === 0) {
			return (
				<View style={{ gap: 8 }}>
					<TvText variant="heading">{t().downloadsEmpty()}</TvText>
					<TvText variant="body">{t().downloadsEmptyHint()}</TvText>
				</View>
			);
		}
		return jobs.map((job) => (
			<JobCard
				key={job.id}
				job={job}
				busy={serverAction.isPending}
				onPlay={() => router.push(`/player/${job.mediaFileId}`)}
				onRetry={() => serverAction.mutate({ jobId: job.id, action: "retry" })}
				onCancel={() => serverAction.mutate({ jobId: job.id, action: "cancel" })}
				onRemove={() => setRemoveJobId(job.id)}
			/>
		));
	};

	return (
		<TvPage title={t().downloadsTitle()} onBack={() => router.back()}>
			<ScrollView contentContainerStyle={{ width: LIST_WIDTH, alignSelf: "center", gap: tvMetrics.rowGap, paddingBottom: 24 }}>
				{removeJobId !== null ? (
					<TvConfirmPanel
						title={t().downloadsRemoveServerTitle()}
						message={t().downloadsRemoveServerMessage()}
						confirmLabel={t().downloadsRemoveServer()}
						cancelLabel={t().confirmCancel()}
						onConfirm={() => {
							serverAction.mutate({ jobId: removeJobId, action: "remove" });
							setRemoveJobId(null);
						}}
						onCancel={() => setRemoveJobId(null)}
					/>
				) : (
					renderList()
				)}
			</ScrollView>
		</TvPage>
	);
}
