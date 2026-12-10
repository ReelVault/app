import { useRouter } from "expo-router";
import Play from "lucide-react-native/icons/play";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import type { reelvault } from "@/client/runtime";
import { isJobInProgress, jobSummary } from "@/features/downloads/download-logic";
import { useDownloadServerAction, useDownloadsQuery } from "@/features/downloads/use-downloads";
import { useAcknowledgeDownloadNotifications } from "@/features/notifications/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvPage } from "@/tv/ui/tv-page";
import { TvConfirmPanel } from "@/tv/ui/tv-panels";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";

type DownloadJob = Awaited<ReturnType<typeof reelvault.downloads.list>>["data"][number];

const LIST_WIDTH = 760;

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

export default function TvDownloadsScreen() {
	const router = useRouter();
	useAcknowledgeDownloadNotifications();
	const [removeJobId, setRemoveJobId] = useState<string | null>(null);
	const query = useDownloadsQuery();
	const jobs = query.data?.data ?? [];
	const { run: runServerAction, busyJobId } = useDownloadServerAction();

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
				busy={busyJobId === job.id}
				onPlay={() => router.push(`/player/${job.mediaFileId}`)}
				onRetry={() => runServerAction(job.id, "retry")}
				onCancel={() => runServerAction(job.id, "cancel")}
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
							runServerAction(removeJobId, "remove");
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
