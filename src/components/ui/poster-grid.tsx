import { FlashList } from "@shopify/flash-list";
import type { ReactElement } from "react";
import { StyleSheet, View } from "react-native";
import { MediaCard, type MediaCardModel } from "@/components/browse/media-card";
import { layout, spacing } from "@/lib/theme";

const GRID_GUTTER = spacing.xs + 2;

const styles = StyleSheet.create({
	content: {
		paddingHorizontal: layout.screenX - GRID_GUTTER,
	},
	item: {
		paddingHorizontal: GRID_GUTTER,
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
					<MediaCard item={item} onPress={() => onPressItem(item.id)} />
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
