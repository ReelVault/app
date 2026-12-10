import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
	type BrowseFilters,
	type BrowseType,
	EMPTY_BROWSE_FILTERS,
	useBrowseItems,
	useCatalogFilterOptions,
} from "@/features/browse/catalog-filter-hooks";
import { useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { type TvChipOption, TvChipRail } from "@/tv/browse/tv-chip-rail";
import { metadataGridItem } from "@/tv/ui/tv-grid-item";
import { TvGridScreen } from "@/tv/ui/tv-grid-screen";

const ALL = "all";

const styles = StyleSheet.create({
	filters: {
		paddingBottom: 4,
	},
});

export default function TvBrowseScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const [filters, setFilters] = useState<BrowseFilters>(EMPTY_BROWSE_FILTERS);
	const catalogOptions = useCatalogFilterOptions();
	const query = useBrowseItems(filters);
	const items = (query.data?.pages ?? []).flatMap((page) => page.data.map((metadata) => metadataGridItem(serverUrl, metadata)));

	const typeOptions: Array<TvChipOption<BrowseType>> = [
		{ value: ALL, label: t().browseAll() },
		{ value: "movie", label: t().browseMovies() },
		{ value: "tv_show", label: t().browseShows() },
	];
	const genreOptions: Array<TvChipOption<string>> = [
		{ value: ALL, label: t().browseAll() },
		...(catalogOptions.data?.genres ?? []).map((genre) => ({ value: genre.value, label: genre.label ?? genre.value })),
	];
	const decadeOptions: Array<TvChipOption<string>> = [
		{ value: ALL, label: t().browseAll() },
		...(catalogOptions.data?.decades ?? []).map((decade) => ({ value: String(decade), label: t().browseDecadeLabel(decade) })),
	];

	return (
		<TvGridScreen
			title={t().browseTitle()}
			items={items}
			header={
				<View style={styles.filters}>
					<TvChipRail<BrowseType>
						label={t().browseType()}
						options={typeOptions}
						value={filters.type}
						onChange={(type) => setFilters((current) => ({ ...current, type }))}
					/>
					<TvChipRail<string>
						label={t().browseGenre()}
						options={genreOptions}
						value={filters.genreId ?? ALL}
						onChange={(key) => setFilters((current) => ({ ...current, genreId: key === ALL ? undefined : key }))}
					/>
					<TvChipRail<string>
						label={t().browseDecade()}
						options={decadeOptions}
						value={filters.decade === undefined ? ALL : String(filters.decade)}
						onChange={(key) => setFilters((current) => ({ ...current, decade: key === ALL ? undefined : Number(key) }))}
					/>
				</View>
			}
			onSelect={(item) => router.push(`/details/${item.id}`)}
			loading={query.isLoading}
			failed={query.isError && items.length === 0}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().browseEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
			}}
			onBack={() => router.back()}
		/>
	);
}
