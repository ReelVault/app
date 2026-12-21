import CloudOff from "lucide-react-native/icons/cloud-off";
import Popcorn from "lucide-react-native/icons/popcorn";
import type { ReactElement } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { type BrowseFilterOption, type BrowseType, useBrowseScreen } from "@/common/features/browse/catalog-filter-hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { toCardItem } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { type ChoiceOption, ChoiceRow } from "@/platforms/phone/ui/choice-row";
import { PosterGrid } from "@/platforms/phone/ui/poster-grid";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";
import { spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	filters: {
		paddingBottom: spacing.md,
	},
	grid: {
		flex: 1,
	},
	footer: {
		paddingVertical: spacing.lg,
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
	const { colors } = useTheme();

	const items = flattenPages(query.data?.pages).map((item) => toCardItem(serverUrl, item));

	let listFooter: ReactElement | null = null;
	if (query.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footer} />;
	} else if (query.isError && items.length > 0) {
		listFooter = (
			<View style={styles.footer}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => retryLoadedPages(query)} />
			</View>
		);
	}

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
				{optionsIsError ? (
					<Stack gap="sm">
						<AppText variant="error">{t().errorGeneric()}</AppText>
						<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(refetchOptions())} />
					</Stack>
				) : null}
			</Stack>
			<View style={styles.grid}>
				<PosterGrid
					items={items}
					onPressItem={(metadataId) => router.push(`/details/${metadataId}`)}
					onEndReached={() => {
						loadNextPage(query);
					}}
					ListFooterComponent={listFooter}
					ListEmptyComponent={
						<QueryState
							loading={query.isLoading}
							failed={query.isError}
							onRetry={() => detach(query.refetch())}
							retryResetKey={`${typeValue}|${genreValue}|${decadeValue}`}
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
