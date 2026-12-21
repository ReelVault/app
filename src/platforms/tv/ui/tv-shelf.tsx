import { memo, useCallback } from "react";
import { FlatList, type ListRenderItem, View } from "react-native";

import type { MediaCardModel } from "@/common/features/browse/media-card-model";

import { tvMetrics } from "./tokens";
import { TvCard, type TvCardShape } from "./tv-card";
import { TvText } from "./tv-text";

export interface TvShelfProps {
	title: string;
	items: readonly MediaCardModel[];
	shape?: TvCardShape;
	onSelect: (item: MediaCardModel) => void;
	onFocusItem?: (item: MediaCardModel) => void;
	paddingLeft?: number;
}

interface ShelfCardProps {
	item: MediaCardModel;
	shape: TvCardShape;
	onSelect: (item: MediaCardModel) => void;
	onFocusItem?: (item: MediaCardModel) => void;
}

const ShelfCard = memo(function ShelfCard({ item, shape, onSelect, onFocusItem }: ShelfCardProps) {
	return (
		<TvCard
			item={item}
			shape={shape}
			onPress={() => onSelect(item)}
			onFocus={onFocusItem === undefined ? undefined : () => onFocusItem(item)}
		/>
	);
});

export function TvShelf({ title, items, shape = "poster", onSelect, onFocusItem, paddingLeft = tvMetrics.contentX }: TvShelfProps) {
	const itemWidth = shape === "landscape" ? tvMetrics.landscapeWidth : tvMetrics.posterWidth;
	const handleSelect = useCallback((item: MediaCardModel) => onSelect(item), [onSelect]);
	const renderItem = useCallback<ListRenderItem<MediaCardModel>>(
		({ item }) => <ShelfCard item={item} shape={shape} onSelect={handleSelect} onFocusItem={onFocusItem} />,
		[shape, handleSelect, onFocusItem],
	);
	if (items.length === 0) return null;
	return (
		<View style={{ gap: 8 }}>
			<TvText variant="heading" style={{ paddingLeft, paddingRight: tvMetrics.safeX }}>
				{title}
			</TvText>
			<FlatList
				removeClippedSubviews={false}
				fadingEdgeLength={tvMetrics.safeX}
				horizontal
				data={items}
				keyExtractor={(item) => item.id}
				initialNumToRender={6}
				maxToRenderPerBatch={4}
				windowSize={3}
				updateCellsBatchingPeriod={50}
				getItemLayout={(_data, index) => ({ length: itemWidth, offset: paddingLeft + index * (itemWidth + tvMetrics.gap), index })}
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={{ paddingLeft, paddingRight: tvMetrics.safeX, paddingVertical: 12, gap: tvMetrics.gap }}
				renderItem={renderItem}
			/>
		</View>
	);
}
