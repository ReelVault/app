import { FlashList } from "@shopify/flash-list";
import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import { MediaCard, type MediaCardModel } from "@/components/browse/media-card";
import { layout } from "@/lib/theme";

export const POSTER_GRID_INSET = layout.cardGap / 2;

const styles = StyleSheet.create({
	content: {
		paddingHorizontal: layout.screenX - POSTER_GRID_INSET,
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

export function PosterGrid({
	items,
	onPressItem,
	ListHeaderComponent,
	ListFooterComponent,
	ListEmptyComponent,
	onEndReached,
}: PosterGridProps) {
	return (
		<FlashList
			data={items}
			numColumns={3}
			renderItem={({ item }) => (
				<View style={styles.item}>
					<MediaCard item={item} onPress={() => onPressItem(item.id)} fluid />
				</View>
			)}
			keyExtractor={(item) => item.id}
			contentContainerStyle={styles.content}
			ListHeaderComponent={ListHeaderComponent}
			ListFooterComponent={ListFooterComponent}
			ListEmptyComponent={ListEmptyComponent}
			onEndReached={onEndReached}
			onEndReachedThreshold={0.5}
		/>
	);
}
