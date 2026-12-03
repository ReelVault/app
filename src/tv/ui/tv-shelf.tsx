import { FlatList, View } from "react-native";
import type { MediaCardModel } from "@/components/browse/media-card";
import { TvCard, type TvCardShape } from "./tv-card";
import { TvText } from "./tv-text";
import { tvMetrics } from "./tv-theme";

export interface TvShelfProps {
	title: string;
	items: readonly MediaCardModel[];
	shape?: TvCardShape;
	onSelect: (item: MediaCardModel) => void;
	onFocusItem?: (item: MediaCardModel) => void;
	paddingLeft?: number;
}

export function TvShelf({ title, items, shape = "poster", onSelect, onFocusItem, paddingLeft = tvMetrics.safeX }: TvShelfProps) {
	if (items.length === 0) return null;
	return (
		<View style={{ gap: 8 }}>
			<TvText variant="heading" style={{ paddingLeft, paddingRight: tvMetrics.safeX }}>
				{title}
			</TvText>
			<FlatList
				horizontal
				data={items}
				keyExtractor={(item) => item.id}
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={{ paddingLeft, paddingRight: tvMetrics.safeX, paddingVertical: 12, gap: tvMetrics.gap }}
				renderItem={({ item }) => (
					<TvCard
						item={item}
						shape={shape}
						onPress={() => onSelect(item)}
						onFocus={onFocusItem === undefined ? undefined : () => onFocusItem(item)}
					/>
				)}
			/>
		</View>
	);
}
