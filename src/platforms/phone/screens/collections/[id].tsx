import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import Layers from "lucide-react-native/icons/layers";
import type { ReactElement, ReactNode } from "react";
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from "react-native";
import { useCollection, useCollectionItems, useCollectionPreview, useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { fontFamily } from "@/common/lib/fonts";
import { resolveImageUrl, toCardItem } from "@/common/lib/media-images";
import { headerFailureVisible } from "@/common/lib/stale-error";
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

function useCollectionScreenData(collectionId: string, name: string | undefined, serverUrl: string | undefined) {
	const collectionQuery = useCollection(collectionId);
	const collection = collectionQuery.data;
	const preview = useCollectionPreview(collectionId);
	// The route id is enough to start the grid; the sort mode comes from the cached list row while
	// the by-id query is still in flight, so the first page no longer waits a full round trip. A cold
	// deep link has neither row nor sort mode and keeps waiting for by-id, as before.
	const sortMode = collection?.sortMode ?? preview?.sortMode;
	const itemsQuery = useCollectionItems(preview !== undefined || collection !== undefined ? collectionId : "", sortMode);
	const heroPoster = preview?.posterImages.at(0);
	return {
		collectionQuery,
		itemsQuery,
		metadataCount: preview?.metadataCount ?? itemsQuery.data?.pages[0]?.total ?? undefined,
		items: flattenPages(itemsQuery.data?.pages).map((item) => toCardItem(serverUrl, item)),
		title: name ?? collection?.name ?? t().collectionsTitle(),
		heroPosterUrl:
			heroPoster !== undefined ? resolveImageUrl(serverUrl, heroPoster.imageId, { width: 900, cacheKey: heroPoster.updatedAt }) : undefined,
		retry: (): void => {
			if (collectionQuery.isError) detach(collectionQuery.refetch());
			if (itemsQuery.isError) detach(itemsQuery.refetch());
		},
		loadMore: (): void => {
			loadNextPage(itemsQuery);
		},
	};
}

export default function CollectionScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const collectionId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const { collectionQuery, itemsQuery, metadataCount, items, title, heroPosterUrl, retry, loadMore } = useCollectionScreenData(
		collectionId,
		name,
		serverUrl,
	);
	const collection = collectionQuery.data;
	const headerFailed = collectionQuery.isError && collection === undefined && items.length === 0;
	const collectionStale =
		!headerFailed &&
		headerFailureVisible({ queryFailed: collectionQuery.isError, hasHeaderData: collection !== undefined, itemCount: items.length });

	let listFooter: ReactElement | null = null;
	if (itemsQuery.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footerRow} />;
	} else if (itemsQuery.isError && items.length > 0) {
		listFooter = (
			<View style={styles.footerRow}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => retryLoadedPages(itemsQuery)} />
			</View>
		);
	}

	return (
		<Screen>
			<AppBar title={collection === undefined ? title : ""} onBack={() => router.back()} />
			<QueryState
				loading={collectionQuery.isLoading || itemsQuery.isLoading}
				failed={(collectionQuery.isError && collection === undefined && items.length === 0) || (itemsQuery.isError && items.length === 0)}
				onRetry={retry}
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
										<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(collectionQuery.refetch())} />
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
