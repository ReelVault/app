import type { CollectionWithRelations } from "@reelvault/sdk/common";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import Layers from "lucide-react-native/icons/layers";
import { StyleSheet, View } from "react-native";
import { CollectionCollage } from "@/components/browse/collection-collage";
import { AppBar } from "@/components/ui/app-bar";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { useCollections, useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const GRID_GUTTER = spacing.xs + 2;

const styles = StyleSheet.create({
	grid: {
		marginHorizontal: -GRID_GUTTER,
	},
	gridContent: {
		paddingBottom: spacing.xxl,
	},
	cell: {
		paddingHorizontal: GRID_GUTTER,
		marginBottom: layout.cardGap,
	},
	card: {
		padding: spacing.sm,
		borderRadius: radius.lg,
		gap: spacing.sm,
	},
	meta: {
		gap: spacing.xs,
	},
	footer: {
		height: spacing.xl,
		alignItems: "center",
	},
});

function CollectionCard({
	collection,
	serverUrl,
	onPress,
}: {
	collection: CollectionWithRelations;
	serverUrl: string | undefined;
	onPress: () => void;
}) {
	const { colors } = useTheme();
	return (
		<AppPressable style={[styles.card, { backgroundColor: colors.surface }]} onPress={onPress} pressedOpacity={0.8}>
			<CollectionCollage images={collection.posterImages} serverUrl={serverUrl} />
			<View style={styles.meta}>
				<AppText variant="body" numberOfLines={2}>
					{collection.name}
				</AppText>
				<AppText variant="caption">{t().collectionItemsCount(collection.metadataCount)}</AppText>
			</View>
		</AppPressable>
	);
}

export default function CollectionsScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const query = useCollections();
	const collections = (query.data?.pages ?? []).flatMap((page) => page.data);

	const loadMore = (): void => {
		if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
	};

	return (
		<Screen>
			<AppBar title={t().collectionsTitle()} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError && collections.length === 0}
				onRetry={() => detach(query.refetch())}
				empty={collections.length === 0}
				icon={Layers}
				emptyTitle={t().collectionsEmpty()}
			>
				<FlashList
					data={collections}
					numColumns={2}
					keyExtractor={(item) => item.id}
					style={styles.grid}
					contentContainerStyle={styles.gridContent}
					renderItem={({ item }) => (
						<View style={styles.cell}>
							<CollectionCard
								collection={item}
								serverUrl={serverUrl}
								onPress={() => router.push({ pathname: `/collections/${item.id}`, params: { name: item.name } })}
							/>
						</View>
					)}
					onEndReachedThreshold={0.5}
					onEndReached={loadMore}
					ListFooterComponent={
						query.hasNextPage ? (
							<View style={styles.footer}>
								{query.isFetchingNextPage ? <AppText variant="caption">{t().loadingGeneric()}</AppText> : null}
							</View>
						) : null
					}
				/>
			</QueryState>
		</Screen>
	);
}
