import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { type GenreSort, sortLabel, useGenre, useGenreItems } from "@/common/features/browse/genre-hooks";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { metadataGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvGridScreen, TvSortChips } from "@/platforms/tv/ui/tv-grid-screen";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

const SORTS: readonly GenreSort[] = ["createdAt", "sortTitle"];

export default function TvGenreScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const genreId = typeof id === "string" ? id : "";
	const genreQuery = useGenre(genreId);
	const paramName = typeof name === "string" ? name : undefined;
	const title = paramName ?? genreQuery.data?.name ?? t().genresTitle();
	const [sort, setSort] = useState<GenreSort>("createdAt");
	const query = useGenreItems(genreId, sort);
	const items = flattenPages(query.data?.pages).map((metadata) => metadataGridItem(serverUrl, metadata));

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
							<TvButton label={t().retryButton()} onPress={() => detach(genreQuery.refetch())} />
						</View>
					) : null}
					<TvSortChips<GenreSort>
						label={t().filterSort()}
						options={SORTS.map((value) => ({ value, label: sortLabel(value) }))}
						value={sort}
						onChange={setSort}
					/>
				</View>
			}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			retryResetKey={`${genreId}|${sort}`}
			emptyMessage={t().genresEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(query);
			}}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={() => retryLoadedPages(query)}
		/>
	);
}
