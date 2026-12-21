import { FlashList, type ListRenderItem } from "@shopify/flash-list";
import { memo, type ReactElement, useCallback } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";

import type { MediaCardModel } from "@/common/features/browse/media-card-model";
import { MediaCard } from "@/platforms/phone/ui/browse/media-card";
import { responsiveColumns } from "@/platforms/phone/ui/responsive";
import { layout } from "@/platforms/phone/ui/tokens";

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

const PosterCell = memo(function PosterCell({ item, onPressItem }: { item: MediaCardModel; onPressItem: (metadataId: string) => void }) {
	const onPress = useCallback(() => onPressItem(item.id), [onPressItem, item.id]);
	return (
		<View style={styles.item}>
			<MediaCard item={item} onPress={onPress} fluid />
		</View>
	);
});

export function PosterGrid({
	items,
	onPressItem,
	ListHeaderComponent,
	ListFooterComponent,
	ListEmptyComponent,
	onEndReached,
}: PosterGridProps) {
	const renderItem = useCallback<ListRenderItem<MediaCardModel>>(
		({ item }) => <PosterCell item={item} onPressItem={onPressItem} />,
		[onPressItem],
	);
	const { width, height } = useWindowDimensions();
	const numColumns = responsiveColumns(width, height, 3, 5);
	return (
		<FlashList
			key={`poster-grid-${numColumns}`}
			data={items}
			numColumns={numColumns}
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
