import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Layers from "lucide-react-native/icons/layers";
import type { ReactElement, ReactNode } from "react";
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from "react-native";

import { useCollectionScreen } from "@/common/features/browse/use-collection-screen";
import { t } from "@/common/i18n/messages";
import { fontFamily } from "@/common/lib/fonts";
import { resolveImageUrl, toCardItem } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { PosterGrid } from "@/platforms/phone/ui/poster-grid";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";
import { layout, spacing, typography } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	footerRow: {
		paddingVertical: spacing.lg,
		alignItems: "center",
	},
	hero: {
		marginHorizontal: -layout.screenX,
		justifyContent: "flex-end",
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.lg,
		gap: spacing.xs,
		overflow: "hidden",
	},
	heroTitle: {
		fontSize: typography.display,
		fontFamily: fontFamily.display,
		lineHeight: typography.display + 4,
	},
	staleRow: {
		paddingVertical: spacing.md,
	},
});

function CollectionHero({ name, count, posterUrl }: { name: string; count: string; posterUrl: string | undefined }): ReactNode {
	const { colors } = useTheme();
	const { width, height } = useWindowDimensions();
	return (
		<View style={[styles.hero, { width, height: height * 0.36, backgroundColor: colors.surfaceElevated }]}>
			{posterUrl !== undefined ? (
				<Image source={{ uri: posterUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
			) : null}
			<LinearGradient
				colors={["rgba(6,6,6,0.1)", "rgba(6,6,6,0.55)", colors.background]}
				locations={[0, 0.5, 1]}
				style={StyleSheet.absoluteFill}
			/>
			<AppText style={styles.heroTitle} numberOfLines={2}>
				{name}
			</AppText>
			<AppText variant="label" color={colors.textMuted}>
				{count}
			</AppText>
		</View>
	);
}

export default function CollectionScreen() {
	const { colors } = useTheme();
	const {
		router,
		serverUrl,
		collectionId,
		collectionQuery,
		collection,
		itemsQuery,
		sortMode,
		metadataCount,
		metadataItems,
		heroPoster,
		title,
		failed,
		collectionStale,
		retry,
		retryCollection,
		loadMore,
		retryMore,
	} = useCollectionScreen();
	const items = metadataItems.map((item) => toCardItem(serverUrl, item));
	const heroPosterUrl =
		heroPoster !== undefined ? resolveImageUrl(serverUrl, heroPoster.imageId, { width: 900, cacheKey: heroPoster.updatedAt }) : undefined;

	let listFooter: ReactElement | null = null;
	if (itemsQuery.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footerRow} />;
	} else if (itemsQuery.isError && items.length > 0) {
		listFooter = (
			<View style={styles.footerRow}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={retryMore} />
			</View>
		);
	}

	return (
		<Screen>
			<AppBar title={collection === undefined ? title : ""} onBack={() => router.back()} />
			<QueryState
				loading={collectionQuery.isLoading || itemsQuery.isLoading}
				failed={failed}
				onRetry={retry}
				retryResetKey={`${collectionId}|${sortMode ?? ""}`}
				empty={items.length === 0}
				icon={Layers}
				emptyTitle={t().emptyGeneric()}
				skeleton={<SkeletonGrid rows={2} />}
			>
				<PosterGrid
					items={items}
					onPressItem={(metadataId) => router.push(`/details/${metadataId}`)}
					onEndReached={loadMore}
					ListHeaderComponent={
						collection === undefined && !collectionStale ? null : (
							<>
								{collection !== undefined && metadataCount !== undefined ? (
									<CollectionHero name={collection.name} count={t().collectionItemsCount(metadataCount)} posterUrl={heroPosterUrl} />
								) : null}
								{collectionStale ? (
									<Stack gap="sm" style={styles.staleRow}>
										<AppText variant="caption">{t().errorGeneric()}</AppText>
										<AppButton label={t().retryButton()} variant="ghost" onPress={retryCollection} />
									</Stack>
								) : null}
							</>
						)
					}
					ListFooterComponent={listFooter}
				/>
			</QueryState>
		</Screen>
	);
}
