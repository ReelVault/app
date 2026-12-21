import { useRouter } from "expo-router";
import { useCallback, useMemo } from "react";

import { useHistoryScreen } from "@/common/features/settings/use-history-screen";
import { t } from "@/common/i18n/messages";
import { formatShortDate } from "@/common/lib/format";
import { resolveImageUrl } from "@/common/lib/media-images";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";
import { TvConfirmDialog } from "@/platforms/tv/ui/tv-panels";

const TILE_COLUMNS = 3;
const THUMB_WIDTH = 480;

export default function TvHistoryScreen() {
	const router = useRouter();
	const {
		serverUrl,
		query,
		items: entries,
		title,
		clearVisible,
		setClearVisible,
		confirmClear,
		cancelClear,
		retry,
		loadMore,
		retryMore,
	} = useHistoryScreen();
	const items = useMemo(
		() =>
			entries.map((entry) => {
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
		[entries, serverUrl],
	);
	const handleSelect = useCallback((item: (typeof items)[number]) => router.push(`/details/${item.metadataId}`), [router]);

	const clearAction =
		items.length === 0 ? undefined : (
			<>
				<TvButton label={t().historyClear()} onPress={() => setClearVisible(true)} />
				{clearVisible ? (
					<TvConfirmDialog
						title={t().historyClearTitle()}
						message={t().historyClearMessage()}
						confirmLabel={t().historyClear()}
						cancelLabel={t().confirmCancel()}
						onConfirm={confirmClear}
						onCancel={cancelClear}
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
			onRetry={retry}
			emptyMessage={t().historyEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={loadMore}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={retryMore}
		/>
	);
}
