import Check from "lucide-react-native/icons/check";
import { memo, type ReactNode, useCallback, useEffect, useRef } from "react";
import { FlatList, type ListRenderItem, StyleSheet, View } from "react-native";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";
import { optionFocusId } from "./tv-player-focus";

const PANEL_WIDTH = 340;
const PANEL_BACKGROUND = "rgba(13,13,13,0.97)";
const ROW_MIN_HEIGHT = 56;
const CHECK_SIZE = 22;

export interface TvPlayerPanelOption {
	key: string;
	label: string;
	selected: boolean;
	onSelect: () => void;
}

export interface TvPlayerPanelProps {
	title: string;
	options: readonly TvPlayerPanelOption[];
	focusedId: string | null;
}

const styles = StyleSheet.create({
	panel: {
		position: "absolute",
		top: 0,
		bottom: 0,
		right: 0,
		width: PANEL_WIDTH,
		paddingHorizontal: tvMetrics.safeX / 2,
		paddingTop: tvMetrics.safeTop,
		paddingBottom: tvMetrics.safeBottom,
		gap: tvMetrics.gap,
		backgroundColor: PANEL_BACKGROUND,
		borderLeftWidth: StyleSheet.hairlineWidth,
		borderLeftColor: tvColors.surfaceElevated,
	},
	list: {
		gap: tvMetrics.gap,
		paddingBottom: tvMetrics.safeBottom,
		paddingHorizontal: 12,
		paddingTop: 6,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		minHeight: ROW_MIN_HEIGHT,
		paddingHorizontal: 16,
		borderRadius: tvMetrics.radius,
	},
	check: {
		width: CHECK_SIZE,
		alignItems: "center",
	},
	label: {
		flex: 1,
	},
});

function rowBackground(focused: boolean, selected: boolean) {
	if (focused) return tvColors.focusFill;
	return selected ? tvColors.surfaceElevated : "transparent";
}

interface PanelRowProps {
	label: string;
	selected: boolean;
	focused: boolean;
}

const PanelRow = memo(function PanelRow({ label, selected, focused }: PanelRowProps): ReactNode {
	const foreground = focused ? tvColors.focusText : tvColors.textPrimary;
	return (
		<View style={[styles.row, { backgroundColor: rowBackground(focused, selected) }]}>
			<View style={styles.check}>{selected ? <Check size={CHECK_SIZE} color={foreground} /> : null}</View>
			<TvText variant="label" color={foreground} style={styles.label}>
				{label}
			</TvText>
		</View>
	);
});

function optionKey(option: TvPlayerPanelOption): string {
	return option.key;
}

export function TvPlayerPanel({ title, options, focusedId }: TvPlayerPanelProps): ReactNode {
	const listRef = useRef<FlatList<TvPlayerPanelOption>>(null);
	const scrolledToRef = useRef<string | null>(null);
	const renderItem = useCallback<ListRenderItem<TvPlayerPanelOption>>(
		({ item }) => <PanelRow label={item.label} selected={item.selected} focused={focusedId === optionFocusId(item.key)} />,
		[focusedId],
	);
	useEffect(() => {
		if (focusedId === null || focusedId === scrolledToRef.current) return;
		const index = options.findIndex((option) => optionFocusId(option.key) === focusedId);
		if (index < 0) return;
		scrolledToRef.current = focusedId;
		listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
	}, [focusedId, options]);
	return (
		<View style={styles.panel}>
			<TvText variant="heading">{title}</TvText>
			<FlatList
				ref={listRef}
				removeClippedSubviews={false}
				data={options}
				keyExtractor={optionKey}
				initialNumToRender={8}
				maxToRenderPerBatch={4}
				windowSize={3}
				updateCellsBatchingPeriod={50}
				onScrollToIndexFailed={({ averageItemLength, index }) => {
					listRef.current?.scrollToOffset({ offset: averageItemLength * index, animated: true });
				}}
				contentContainerStyle={styles.list}
				renderItem={renderItem}
			/>
		</View>
	);
}
