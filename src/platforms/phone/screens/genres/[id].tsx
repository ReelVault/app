import { useLocalSearchParams, useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Popcorn from "lucide-react-native/icons/popcorn";
import { type ReactElement, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { type GenreSort, sortLabel, useGenre, useGenreItems } from "@/common/features/browse/genre-hooks";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { toCardItem } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { PosterGrid } from "@/platforms/phone/ui/poster-grid";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, layout, spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	sortRow: {
		...rowStyle({ gap: "xs", align: "center", justify: "center" }),
		minHeight: layout.touchTarget,
		paddingTop: spacing.xl,
		paddingBottom: spacing.md,
	},
	footer: {
		paddingVertical: spacing.lg,
	},
});

export default function GenreScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const genreId = typeof id === "string" ? id : "";
	const genreQuery = useGenre(genreId);
	const paramName = typeof name === "string" ? name : undefined;
	const title = paramName ?? genreQuery.data?.name ?? t().genresTitle();
	const [sort, setSort] = useState<GenreSort>("createdAt");
	const query = useGenreItems(genreId, sort);
	const items = flattenPages(query.data?.pages).map((item) => toCardItem(serverUrl, item));
	const sortPrefix = `${t().filterSort()}: `;
	const loadMore = (): void => {
		loadNextPage(query);
	};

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

	return (
		<Screen>
			<AppBar title={title} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError && items.length === 0}
				onRetry={() => detach(query.refetch())}
				empty={items.length === 0}
				icon={Popcorn}
				emptyTitle={t().genresEmpty()}
				skeleton={<SkeletonGrid rows={3} />}
			>
				<PosterGrid
					items={items}
					onPressItem={(itemId) => router.push(`/details/${itemId}`)}
					onEndReached={loadMore}
					ListHeaderComponent={
						<>
							{genreQuery.isError ? (
								<Stack gap="sm">
									<AppText variant="caption">{t().errorGeneric()}</AppText>
									<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(genreQuery.refetch())} />
								</Stack>
							) : null}
							<AppPressable
								style={styles.sortRow}
								onPress={() => setSort(sort === "createdAt" ? "sortTitle" : "createdAt")}
								pressedOpacity={0.6}
							>
								<AppText variant="body">{sortPrefix}</AppText>
								<AppText variant="body" color={colors.accent}>
									{sortLabel(sort)}
								</AppText>
								<ChevronDown size={iconSize.md} color={colors.textPrimary} />
							</AppPressable>
						</>
					}
					ListFooterComponent={listFooter}
				/>
			</QueryState>
		</Screen>
	);
}
