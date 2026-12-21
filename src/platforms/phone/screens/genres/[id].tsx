import ChevronDown from "lucide-react-native/icons/chevron-down";
import Popcorn from "lucide-react-native/icons/popcorn";
import type { ReactElement } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { sortLabel } from "@/common/features/browse/genre-hooks";
import { useGenreScreen } from "@/common/features/browse/use-genre-screen";
import { t } from "@/common/i18n/messages";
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
	const { colors } = useTheme();
	const { router, serverUrl, genreId, genreQuery, title, sort, toggleSort, query, metadataItems, retry, retryGenre, loadMore, retryMore } =
		useGenreScreen();
	const items = metadataItems.map((item) => toCardItem(serverUrl, item));
	const sortPrefix = `${t().filterSort()}: `;

	let listFooter: ReactElement | null = null;
	if (query.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footer} />;
	} else if (query.isError && items.length > 0) {
		listFooter = (
			<View style={styles.footer}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={retryMore} />
			</View>
		);
	}

	return (
		<Screen>
			<AppBar title={title} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError && items.length === 0}
				onRetry={retry}
				retryResetKey={`${genreId}|${sort}`}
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
									<AppButton label={t().retryButton()} variant="ghost" onPress={retryGenre} />
								</Stack>
							) : null}
							<AppPressable style={styles.sortRow} onPress={toggleSort} pressedOpacity={0.6}>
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
