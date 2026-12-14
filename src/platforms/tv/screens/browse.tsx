import { useCallback, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { type BrowseType, useBrowseScreen } from "@/common/features/browse/catalog-filter-hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { TvChipRail } from "@/platforms/tv/screens/browse/tv-chip-rail";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { metadataGridItem, type TvGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors } from "@/platforms/tv/ui/tv-theme";

const styles = StyleSheet.create({
	filters: {
		paddingBottom: 4,
	},
	optionsError: {
		gap: 8,
		alignItems: "flex-start",
		paddingTop: 8,
	},
});

export default function TvBrowseScreen() {
	const {
		router,
		serverUrl,
		query,
		optionsIsError,
		refetchOptions,
		typeOptions,
		genreOptions,
		decadeOptions,
		typeValue,
		genreValue,
		decadeValue,
		selectType,
		selectGenre,
		selectDecade,
	} = useBrowseScreen();
	const items = useMemo(
		() => flattenPages(query.data?.pages).map((metadata) => metadataGridItem(serverUrl, metadata)),
		[query.data?.pages, serverUrl],
	);
	const handleSelect = useCallback((item: TvGridItem) => router.push(`/details/${item.id}`), [router]);

	return (
		<TvGridScreen
			title={t().browseTitle()}
			items={items}
			header={
				<View style={styles.filters}>
					<TvChipRail<BrowseType> label={t().browseType()} options={typeOptions} value={typeValue} onChange={selectType} />
					<TvChipRail<string> label={t().browseGenre()} options={genreOptions} value={genreValue} onChange={selectGenre} />
					<TvChipRail<string> label={t().browseDecade()} options={decadeOptions} value={decadeValue} onChange={selectDecade} />
					{optionsIsError ? (
						<View style={styles.optionsError}>
							<TvText variant="caption" color={tvColors.danger}>
								{t().errorGeneric()}
							</TvText>
							<TvButton label={t().retryButton()} onPress={() => detach(refetchOptions())} />
						</View>
					) : null}
				</View>
			}
			onSelect={handleSelect}
			loading={query.isLoading}
			failed={query.isError && items.length === 0}
			onRetry={() => detach(query.refetch())}
			retryResetKey={`${typeValue}|${genreValue}|${decadeValue}`}
			emptyMessage={t().browseEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(query);
			}}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={() => retryLoadedPages(query)}
		/>
	);
}
