import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import Layers from "lucide-react-native/icons/layers";
import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppText } from "@/components/ui/app-text";
import { PosterGrid } from "@/components/ui/poster-grid";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { useCollection, useCollectionItems, useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { fontFamily } from "@/lib/fonts";
import { resolveImageUrl, toCardItem } from "@/lib/media-images";
import { layout, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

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
				colors={["rgba(12,12,12,0.1)", "rgba(12,12,12,0.55)", colors.background]}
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
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const collectionId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const collectionQuery = useCollection(collectionId);
	const collection = collectionQuery.data;
	const itemsQuery = useCollectionItems(collection?.id ?? "", collection?.sortMode);
	const items = (itemsQuery.data?.pages ?? []).flatMap((page) => page.data.map((item) => toCardItem(serverUrl, item)));
	const title = name ?? collection?.name ?? t().collectionsTitle();
	const heroPoster = collection?.posterImages.at(0);
	const heroPosterUrl =
		heroPoster !== undefined ? resolveImageUrl(serverUrl, heroPoster.imageId, { width: 900, cacheKey: heroPoster.updatedAt }) : undefined;

	const loadMore = (): void => {
		if (itemsQuery.hasNextPage && !itemsQuery.isFetchingNextPage) detach(itemsQuery.fetchNextPage());
	};

	const retry = (): void => {
		if (collectionQuery.isError) detach(collectionQuery.refetch());
		if (itemsQuery.isError) detach(itemsQuery.refetch());
	};

	return (
		<Screen>
			<AppBar title={collection === undefined ? title : ""} onBack={() => router.back()} />
			<QueryState
				loading={collectionQuery.isLoading || itemsQuery.isLoading}
				failed={collectionQuery.isError || itemsQuery.isError}
				onRetry={retry}
				empty={collection === undefined || items.length === 0}
				icon={Layers}
				emptyTitle={t().emptyGeneric()}
				skeleton={<SkeletonGrid rows={2} />}
			>
				<PosterGrid
					items={items}
					onPressItem={(metadataId) => router.push(`/details/${metadataId}`)}
					onEndReached={loadMore}
					ListHeaderComponent={
						collection === undefined ? null : (
							<CollectionHero name={collection.name} count={t().collectionItemsCount(collection.metadataCount)} posterUrl={heroPosterUrl} />
						)
					}
					ListFooterComponent={
						itemsQuery.isFetchingNextPage ? (
							<View style={styles.footerRow}>
								<AppText variant="caption">{t().loadingGeneric()}</AppText>
							</View>
						) : null
					}
				/>
			</QueryState>
		</Screen>
	);
}
