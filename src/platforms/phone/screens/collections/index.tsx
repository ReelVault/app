import type { CollectionWithRelations } from "@reelvault/sdk/common";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import Layers from "lucide-react-native/icons/layers";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useCollections, useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage } from "@/common/features/browse/infinite-list";
import { SEARCH_DEBOUNCE_MS } from "@/common/features/browse/search-hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { layout, radius, spacing } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { useDebouncedValue } from "@/common/lib/use-debounced-value";
import { AppText } from "@/common/ui/app-text";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { CollectionCollage } from "@/platforms/phone/ui/browse/collection-collage";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";

const GRID_GUTTER = spacing.xs + 2;

const styles = StyleSheet.create({
	filter: {
		paddingBottom: spacing.sm,
	},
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
	const [filter, setFilter] = useState("");
	const query = useCollections(useDebouncedValue(filter, SEARCH_DEBOUNCE_MS));
	const collections = flattenPages(query.data?.pages);

	const loadMore = (): void => {
		loadNextPage(query);
	};

	return (
		<Screen>
			<AppBar title={t().collectionsTitle()} onBack={() => router.back()} />
			<View style={styles.filter}>
				<AppTextInput
					value={filter}
					onChangeText={setFilter}
					placeholder={t().collectionsFilterPlaceholder()}
					autoCapitalize="none"
					autoCorrect={false}
					returnKeyType="search"
					accessibilityLabel={t().collectionsFilterPlaceholder()}
				/>
			</View>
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
