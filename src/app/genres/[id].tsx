import { useLocalSearchParams, useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Popcorn from "lucide-react-native/icons/popcorn";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { PosterGrid } from "@/components/ui/poster-grid";
import { QueryState } from "@/components/ui/query-state";
import { rowStyle } from "@/components/ui/row-style";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { type GenreSort, useGenre, useGenreItems } from "@/features/browse/genre-hooks";
import { useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { toCardItem } from "@/lib/media-images";
import { iconSize, layout, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	sortRow: {
		...rowStyle({ gap: "xs", align: "center", justify: "center" }),
		minHeight: layout.touchTarget,
		paddingTop: spacing.xl,
		paddingBottom: spacing.md,
	},
	footer: {
		height: spacing.xl,
	},
});

function sortLabel(sort: GenreSort): string {
	return sort === "createdAt" ? t().sortNewest() : t().sortTitle();
}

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
	const items = (query.data?.pages ?? []).flatMap((page) => page.data.map((item) => toCardItem(serverUrl, item)));
	const sortPrefix = `${t().filterSort()}: `;
	const loadMore = (): void => {
		if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
	};

	return (
		<Screen>
			<AppBar title={title} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError}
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
					}
					ListFooterComponent={query.hasNextPage ? <View style={styles.footer} /> : null}
				/>
			</QueryState>
		</Screen>
	);
}
