import CloudOff from "lucide-react-native/icons/cloud-off";
import Popcorn from "lucide-react-native/icons/popcorn";
import { StyleSheet, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { type ChoiceOption, ChoiceRow } from "@/components/ui/choice-row";
import { PosterGrid } from "@/components/ui/poster-grid";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
import { type BrowseFilterOption, type BrowseType, useBrowseScreen } from "@/features/browse/catalog-filter-hooks";
import { flattenPages, loadNextPage } from "@/features/browse/infinite-list";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { toCardItem } from "@/lib/media-images";
import { spacing } from "@/lib/theme";

const styles = StyleSheet.create({
	filters: {
		paddingBottom: spacing.md,
	},
	grid: {
		flex: 1,
	},
});

function toChoiceOption<T extends string>(option: BrowseFilterOption<T>): ChoiceOption<T> {
	return { key: option.value, label: option.label };
}

export default function BrowseScreen() {
	const {
		router,
		serverUrl,
		query,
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

	const items = flattenPages(query.data?.pages).map((item) => toCardItem(serverUrl, item));

	const typeChoices: Array<ChoiceOption<BrowseType>> = typeOptions.map((option) => toChoiceOption(option));
	const genreChoices: Array<ChoiceOption<string>> = genreOptions.map((option) => toChoiceOption(option));
	const decadeChoices: Array<ChoiceOption<string>> = decadeOptions.map((option) => toChoiceOption(option));

	return (
		<Screen>
			<AppBar title={t().browseTitle()} onBack={() => router.back()} />
			<Stack gap="md" style={styles.filters}>
				<ChoiceRow<BrowseType> label={t().browseType()} options={typeChoices} selected={typeValue} onSelect={selectType} />
				<ChoiceRow<string> label={t().browseGenre()} options={genreChoices} selected={genreValue} onSelect={selectGenre} />
				<ChoiceRow<string> label={t().browseDecade()} options={decadeChoices} selected={decadeValue} onSelect={selectDecade} />
			</Stack>
			<View style={styles.grid}>
				<PosterGrid
					items={items}
					onPressItem={(metadataId) => router.push(`/details/${metadataId}`)}
					onEndReached={() => {
						loadNextPage(query);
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
