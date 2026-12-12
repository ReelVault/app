import { FlashList, type ListRenderItem } from "@shopify/flash-list";
import { type ReactElement, useCallback } from "react";
import { StyleSheet, View } from "react-native";
import type { MediaCardModel } from "@/common/features/browse/media-card-model";
import { layout } from "@/common/lib/theme";
import { MediaCard } from "@/platforms/phone/ui/browse/media-card";

export const POSTER_GRID_INSET = layout.cardGap / 2;

const styles = StyleSheet.create({
	list: {
		marginHorizontal: -POSTER_GRID_INSET,
	},
	item: {
		paddingHorizontal: POSTER_GRID_INSET,
		marginBottom: layout.cardGap,
	},
});

interface PosterGridProps {
	items: readonly MediaCardModel[];
	onPressItem: (metadataId: string) => void;
	ListHeaderComponent?: ReactElement | null;
	ListFooterComponent?: ReactElement | null;
	ListEmptyComponent?: ReactElement | null;
	onEndReached?: () => void;
}

const keyExtractor = (item: MediaCardModel) => item.id;

export function PosterGrid({
	items,
	onPressItem,
	ListHeaderComponent,
	ListFooterComponent,
	ListEmptyComponent,
	onEndReached,
}: PosterGridProps) {
	const renderItem = useCallback<ListRenderItem<MediaCardModel>>(
		({ item }) => (
			<View style={styles.item}>
				<MediaCard item={item} onPress={() => onPressItem(item.id)} fluid />
			</View>
		),
		[onPressItem],
	);
	return (
		<FlashList
			data={items}
			numColumns={3}
			renderItem={renderItem}
			keyExtractor={keyExtractor}
			style={styles.list}
			ListHeaderComponent={ListHeaderComponent}
			ListFooterComponent={ListFooterComponent}
			ListEmptyComponent={ListEmptyComponent}
			onEndReached={onEndReached}
			onEndReachedThreshold={0.5}
		/>
	);
}
