import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { useClearWatchedHistory, useWatchedHistory } from "@/common/features/settings/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { formatShortDate } from "@/common/lib/format";
import { resolveImageUrl } from "@/common/lib/media-images";
import { showToast } from "@/common/lib/toast-store";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";
import { TvConfirmDialog } from "@/platforms/tv/ui/tv-panels";

const TILE_COLUMNS = 3;
const THUMB_WIDTH = 480;

export default function TvHistoryScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { name } = useLocalSearchParams<{ name?: string }>();
	const query = useWatchedHistory();
	const clearHistory = useClearWatchedHistory();
	const [clearArmed, setClearArmed] = useState(false);
	const items = useMemo(
		() =>
			flattenPages(query.data?.pages).map((entry) => {
				const thumbId = entry.episode?.imageId ?? entry.backdrop?.id ?? null;
				const watched = formatShortDate(entry.watchedAt);
				const episodeLabel = entry.episode ? t().detailsEpisodeLabel(entry.episode.episodeNumber, entry.episode.title) : undefined;
				return {
					id: entry.id,
					metadataId: entry.metadata.id,
					title: entry.metadata.title,
					subtitle: episodeLabel !== undefined ? `${episodeLabel} · ${watched}` : watched,
					imageUrl:
						thumbId !== null
							? resolveImageUrl(serverUrl, thumbId, { width: THUMB_WIDTH, cacheKey: entry.backdrop?.updatedAt ?? undefined })
							: undefined,
				};
			}),
		[query.data?.pages, serverUrl],
	);
	const handleSelect = useCallback((item: (typeof items)[number]) => router.push(`/details/${item.metadataId}`), [router]);
	const title = typeof name === "string" && name.length > 0 ? name : t().settingsHistory();

	const clearAction =
		items.length === 0 ? undefined : (
			<>
				<TvButton label={t().historyClear()} onPress={() => setClearArmed(true)} />
				{clearArmed ? (
					<TvConfirmDialog
						title={t().historyClearTitle()}
						message={t().historyClearMessage()}
						confirmLabel={t().historyClear()}
						cancelLabel={t().confirmCancel()}
						onConfirm={() => {
							setClearArmed(false);
							clearHistory.mutate(undefined, {
								onSuccess: () => showToast(t().historyCleared(), "success"),
								onError: () => showToast(t().errorGeneric(), "error"),
							});
						}}
						onCancel={() => setClearArmed(false)}
					/>
				) : null}
			</>
		);

	return (
		<TvGridScreen
			title={title}
			variant="tile"
			columns={TILE_COLUMNS}
			items={items}
			titleAction={clearAction}
			onSelect={handleSelect}
			loading={query.isLoading}
			failed={query.isError && items.length === 0}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().historyEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(query);
			}}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={() => retryLoadedPages(query)}
		/>
	);
}
