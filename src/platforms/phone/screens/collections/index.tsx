import type { CollectionWithRelations } from "@reelvault/sdk/common";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import Layers from "lucide-react-native/icons/layers";
import { type ReactElement, useState } from "react";
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from "react-native";

import { useCollections, useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { SEARCH_DEBOUNCE_MS } from "@/common/features/browse/search-hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { useTheme } from "@/common/lib/theme-context";
import { useDebouncedValue } from "@/common/lib/use-debounced-value";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { CollectionCollage } from "@/platforms/phone/ui/browse/collection-collage";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { responsiveColumns } from "@/platforms/phone/ui/responsive";
import { Screen } from "@/platforms/phone/ui/screen";
import { layout, radius, spacing } from "@/platforms/phone/ui/tokens";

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
		paddingVertical: spacing.lg,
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
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const { width, height } = useWindowDimensions();
	const numColumns = responsiveColumns(width, height, 2, 3);
	const [filter, setFilter] = useState("");
	const debouncedFilter = useDebouncedValue(filter, SEARCH_DEBOUNCE_MS);
	const query = useCollections(debouncedFilter);
	const collections = flattenPages(query.data?.pages);
	const filtering = filter.trim().length > 0;

	const loadMore = (): void => {
		loadNextPage(query);
	};

	let listFooter: ReactElement | null = null;
	if (query.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footer} />;
	} else if (query.isError && collections.length > 0) {
		listFooter = (
			<View style={styles.footer}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => retryLoadedPages(query)} />
			</View>
		);
	}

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
				retryResetKey={debouncedFilter.trim()}
				empty={collections.length === 0}
				icon={Layers}
				emptyTitle={filtering ? t().collectionsFilterEmpty() : t().collectionsEmpty()}
				emptyActionLabel={filtering ? t().filterClear() : undefined}
				onEmptyAction={filtering ? () => setFilter("") : undefined}
			>
				<FlashList
					key={`collections-grid-${numColumns}`}
					data={collections}
					numColumns={numColumns}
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
					ListFooterComponent={listFooter}
				/>
			</QueryState>
		</Screen>
	);
}
