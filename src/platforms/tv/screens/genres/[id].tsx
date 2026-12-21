import { View } from "react-native";

import { GENRE_SORTS, type GenreSort, sortLabel } from "@/common/features/browse/genre-hooks";
import { useGenreScreen } from "@/common/features/browse/use-genre-screen";
import { t } from "@/common/i18n/messages";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { metadataGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvGridScreen, TvSortChips } from "@/platforms/tv/ui/tv-grid-screen";
import { TvText } from "@/platforms/tv/ui/tv-text";

export default function TvGenreScreen() {
	const { router, serverUrl, genreId, genreQuery, title, sort, setSort, query, metadataItems, retry, retryGenre, loadMore, retryMore } =
		useGenreScreen();
	const items = metadataItems.map((metadata) => metadataGridItem(serverUrl, metadata));

	return (
		<TvGridScreen
			title={title}
			items={items}
			onSelect={(item) => router.push(`/details/${item.id}`)}
			header={
				<View>
					{genreQuery.isError ? (
						<View style={{ gap: tvMetrics.gap, alignItems: "flex-start", paddingBottom: tvMetrics.gap }}>
							<TvText variant="caption" color={tvColors.danger}>
								{t().errorGeneric()}
							</TvText>
							<TvButton label={t().retryButton()} onPress={retryGenre} />
						</View>
					) : null}
					<TvSortChips<GenreSort>
						label={t().filterSort()}
						options={GENRE_SORTS.map((value) => ({ value, label: sortLabel(value) }))}
						value={sort}
						onChange={setSort}
					/>
				</View>
			}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={retry}
			retryResetKey={`${genreId}|${sort}`}
			emptyMessage={t().genresEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={loadMore}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={retryMore}
		/>
	);
}
