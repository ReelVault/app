import type { DownloadsListResponse } from "@reelvault/sdk";
import { useRouter } from "expo-router";
import Play from "lucide-react-native/icons/play";
import { ScrollView, View } from "react-native";

import { useServerUrl } from "@/common/features/browse/hooks";
import { loadNextPage } from "@/common/features/browse/infinite-list";
import { jobActions, jobSummary } from "@/common/features/downloads/download-logic";
import { useDownloadsScreenCore } from "@/common/features/downloads/use-downloads";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/common/ui/query-retry";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvPage } from "@/platforms/tv/ui/tv-page";
import { TvConfirmDialog } from "@/platforms/tv/ui/tv-panels";
import { TvText } from "@/platforms/tv/ui/tv-text";

type DownloadJob = DownloadsListResponse["data"][number];

const LIST_WIDTH = tvSize(760);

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
	const actions = jobActions(job, { surface: "tv" });
	return (
		<View style={{ gap: 10, padding: 20, borderRadius: tvMetrics.radiusLg, backgroundColor: tvColors.surface }}>
			<TvText variant="label" numberOfLines={2}>
				{job.fileName ?? job.mediaFileId}
			</TvText>
			<TvText variant="caption">{jobSummary(job, { surface: "tv" })}</TvText>
			{actions.inProgress ? <ProgressBar percent={job.progressPercent} /> : null}
			<View style={{ flexDirection: "row", flexWrap: "wrap", gap: tvMetrics.gap }}>
				{actions.play ? <TvButton primary label={t().detailsPlay()} icon={Play} disabled={busy} onPress={onPlay} /> : null}
				{actions.retry ? <TvButton label={t().downloadsRetry()} disabled={busy} onPress={onRetry} /> : null}
				{actions.cancel ? <TvButton label={t().downloadsCancel()} disabled={busy} onPress={onCancel} /> : null}
				{actions.removeFromServer ? <TvButton label={t().downloadsRemoveServer()} disabled={busy} onPress={onRemove} /> : null}
			</View>
		</View>
	);
}

export default function TvDownloadsScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const { query, jobs, busyJobId, runServerAction, removeJobId, requestRemove, confirmRemove, cancelRemove } = useDownloadsScreenCore();
	// The stale-list retry stays mounted while its refetch runs: `isFetching` (not next-page
	// fetching) is the loading signal, because the retry refetches the loaded pages.
	const resetKey = retryResetKeyWithIdentity(serverUrl, activeProfileId);
	const showStaleRetry = useRetryAfterFailure(query.isFetching, query.isError && jobs.length > 0, resetKey);
	const showRetry = useRetryAfterFailure(query.isLoading, query.isError && jobs.length === 0, resetKey);

	const renderList = () => {
		if (showRetry) {
			return (
				<View style={{ gap: 12, alignItems: "flex-start" }}>
					<TvText variant="body">{t().errorGeneric()}</TvText>
					<TvButton primary label={t().retryButton()} onPress={() => detach(query.refetch())} />
				</View>
			);
		}
		if (query.isLoading) return <TvText variant="body">{t().loadingGeneric()}</TvText>;
		if (jobs.length === 0) {
			return (
				<View style={{ gap: 8 }}>
					<TvText variant="heading">{t().downloadsEmpty()}</TvText>
					<TvText variant="body">{t().downloadsEmptyHint()}</TvText>
				</View>
			);
		}
		return (
			<>
				{jobs.map((job) => (
					<JobCard
						key={job.id}
						job={job}
						busy={busyJobId === job.id}
						onPlay={() => router.push(`/player/${job.mediaFileId}`)}
						onRetry={() => runServerAction(job.id, "retry")}
						onCancel={() => runServerAction(job.id, "cancel")}
						onRemove={() => requestRemove(job.id)}
					/>
				))}
				{query.isFetchingNextPage ? <TvText variant="body">{t().loadingGeneric()}</TvText> : null}
				{showStaleRetry ? (
					<View style={{ gap: 12, alignItems: "flex-start" }}>
						<TvText variant="body">{t().errorGeneric()}</TvText>
						<TvButton primary label={t().retryButton()} onPress={() => detach(query.refetch())} />
					</View>
				) : null}
				{!showStaleRetry && query.hasNextPage && !query.isFetchingNextPage ? (
					<TvButton label={t().searchLoadMore()} onPress={() => loadNextPage(query)} />
				) : null}
			</>
		);
	};

	return (
		<TvPage title={t().downloadsTitle()}>
			<ScrollView contentContainerStyle={{ width: LIST_WIDTH, alignSelf: "center", gap: tvMetrics.rowGap, paddingBottom: 24 }}>
				{renderList()}
			</ScrollView>
			{removeJobId !== null ? (
				<TvConfirmDialog
					title={t().downloadsRemoveServerTitle()}
					message={t().downloadsRemoveServerMessage()}
					confirmLabel={t().downloadsRemoveServer()}
					cancelLabel={t().confirmCancel()}
					onConfirm={confirmRemove}
					onCancel={cancelRemove}
				/>
			) : null}
		</TvPage>
	);
}
