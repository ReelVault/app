import { useRouter } from "expo-router";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Popcorn from "lucide-react-native/icons/popcorn";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { type ChoiceOption, ChoiceRow } from "@/components/ui/choice-row";
import { PosterGrid } from "@/components/ui/poster-grid";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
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
import { toCardItem } from "@/lib/media-images";
import { layout, spacing } from "@/lib/theme";

const ALL = "all";

const styles = StyleSheet.create({
	filters: {
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.md,
	},
	grid: {
		flex: 1,
	},
});

function typeChoices(): Array<ChoiceOption<BrowseType>> {
	return [
		{ key: ALL, label: t().browseAll() },
		{ key: "movie", label: t().browseMovies() },
		{ key: "tv_show", label: t().browseShows() },
	];
}

export default function BrowseScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const [filters, setFilters] = useState<BrowseFilters>(EMPTY_BROWSE_FILTERS);
	const catalogOptions = useCatalogFilterOptions();
	const query = useBrowseItems(filters);

	const items = (query.data?.pages ?? []).flatMap((page) => page.data.map((item) => toCardItem(serverUrl, item)));

	const genreChoices: Array<ChoiceOption<string>> = [
		{ key: ALL, label: t().browseAll() },
		...(catalogOptions.data?.genres ?? []).map((genre) => ({ key: genre.value, label: genre.label ?? genre.value })),
	];
	const decadeChoices: Array<ChoiceOption<string>> = [
		{ key: ALL, label: t().browseAll() },
		...(catalogOptions.data?.decades ?? []).map((decade) => ({ key: String(decade), label: t().browseDecadeLabel(decade) })),
	];

	return (
		<Screen>
			<AppBar title={t().browseTitle()} onBack={() => router.back()} />
			<Stack gap="md" style={styles.filters}>
				<ChoiceRow<BrowseType>
					label={t().browseType()}
					options={typeChoices()}
					selected={filters.type}
					onSelect={(key) => setFilters((current) => ({ ...current, type: key }))}
				/>
				<ChoiceRow<string>
					label={t().browseGenre()}
					options={genreChoices}
					selected={filters.genreId ?? ALL}
					onSelect={(key) => setFilters((current) => ({ ...current, genreId: key === ALL ? undefined : key }))}
				/>
				<ChoiceRow<string>
					label={t().browseDecade()}
					options={decadeChoices}
					selected={filters.decade === undefined ? ALL : String(filters.decade)}
					onSelect={(key) => setFilters((current) => ({ ...current, decade: key === ALL ? undefined : Number(key) }))}
				/>
			</Stack>
			<View style={styles.grid}>
				<PosterGrid
					items={items}
					onPressItem={(metadataId) => router.push(`/details/${metadataId}`)}
					onEndReached={() => {
						if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
					}}
					ListEmptyComponent={
						<QueryState
							loading={query.isLoading}
							failed={query.isError}
							onRetry={() => detach(query.refetch())}
							empty
							icon={Popcorn}
							errorIcon={CloudOff}
							emptyTitle={t().browseEmpty()}
							skeleton={<SkeletonGrid rows={3} />}
						>
							{null}
						</QueryState>
					}
				/>
			</View>
		</Screen>
	);
}
