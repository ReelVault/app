import { useCallback, useRef } from "react";
import { FlatList, StyleSheet, View } from "react-native";

import { tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvText } from "@/platforms/tv/ui/tv-text";

const LABEL_WIDTH = tvSize(96);
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 50 };

const styles = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "center",
		paddingBottom: 8,
	},
	label: {
		width: LABEL_WIDTH,
	},
	scroll: {
		flex: 1,
	},
	chips: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingHorizontal: 6,
		paddingVertical: 6,
	},
});

export interface TvChipOption<T extends string> {
	value: T;
	label: string;
}

export interface TvChipRailProps<T extends string> {
	label: string;
	options: ReadonlyArray<TvChipOption<T>>;
	value: T;
	onChange: (value: T) => void;
}

export function TvChipRail<T extends string>({ label, options, value, onChange }: TvChipRailProps<T>) {
	const listRef = useRef<FlatList<TvChipOption<T>>>(null);
	const visibleRangeRef = useRef({ first: 0, last: -1 });
	const handleViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: Array<{ index: number | undefined }> }) => {
		let first = Number.POSITIVE_INFINITY;
		let last = -1;
		for (const viewable of viewableItems) {
			if (viewable.index === undefined) continue;
			first = Math.min(first, viewable.index);
			last = Math.max(last, viewable.index);
		}
		if (last >= 0) visibleRangeRef.current = { first, last };
	}, []);
	const handleChipFocus = useCallback((index: number) => {
		const { first, last } = visibleRangeRef.current;
		if (index >= first && index <= last) return;
		listRef.current?.scrollToIndex({ index, viewPosition: index < first ? 0 : 1, animated: true });
	}, []);
	return (
		<View style={styles.row}>
			<TvText variant="body" style={styles.label}>
				{label}
			</TvText>
			<FlatList
				removeClippedSubviews={false}
				fadingEdgeLength={tvMetrics.safeX}
				ref={listRef}
				horizontal
				data={options}
				extraData={value}
				keyExtractor={(option) => option.value}
				initialNumToRender={8}
				maxToRenderPerBatch={4}
				windowSize={3}
				updateCellsBatchingPeriod={50}
				viewabilityConfig={VIEWABILITY_CONFIG}
				onViewableItemsChanged={handleViewableItemsChanged}
				onScrollToIndexFailed={({ averageItemLength, index }) => {
					listRef.current?.scrollToOffset({ offset: averageItemLength * index, animated: true });
				}}
				showsHorizontalScrollIndicator={false}
				style={styles.scroll}
				contentContainerStyle={styles.chips}
				renderItem={({ item, index }) => (
					<TvButton
						label={item.label}
						primary={item.value === value}
						accessibilityState={{ selected: item.value === value }}
						onPress={() => onChange(item.value)}
						onFocus={() => handleChipFocus(index)}
					/>
				)}
			/>
		</View>
	);
}
