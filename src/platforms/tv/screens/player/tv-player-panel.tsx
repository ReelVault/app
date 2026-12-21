import Check from "lucide-react-native/icons/check";
import { memo, type ReactNode, useCallback, useEffect, useRef } from "react";
import { type AccessibilityActionEvent, FlatList, type ListRenderItem, StyleSheet, View } from "react-native";

import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvText } from "@/platforms/tv/ui/tv-text";

import { optionFocusId, pickerRowAccessibilityState } from "./tv-player-focus";
import { panelScrollOffset } from "./tv-player-panel-scroll";

const PANEL_WIDTH = tvSize(340);
const PANEL_BACKGROUND = "rgba(13,13,13,0.97)";
const ROW_MIN_HEIGHT = tvSize(56);
const CHECK_SIZE = tvSize(22);
const LIST_PADDING_TOP = tvSize(6);
const MAX_PANEL_SCROLL_RETRIES = 5;

export interface TvPlayerPanelOption {
	key: string;
	label: string;
	selected: boolean;
	disabled?: boolean;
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
		paddingTop: LIST_PADDING_TOP,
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
	disabled?: boolean;
	focused: boolean;
	onSelect: () => void;
}

const panelRowActions = [{ name: "activate" }];

const PanelRow = memo(function PanelRow({ label, selected, disabled = false, focused, onSelect }: PanelRowProps): ReactNode {
	const foreground = focused ? tvColors.focusText : tvColors.textPrimary;
	return (
		<View
			accessible
			accessibilityRole="button"
			accessibilityLabel={label}
			accessibilityState={pickerRowAccessibilityState(selected, disabled)}
			accessibilityActions={panelRowActions}
			onAccessibilityAction={(event: AccessibilityActionEvent) => {
				if (!disabled && event.nativeEvent.actionName === "activate") onSelect();
			}}
			style={[styles.row, { backgroundColor: rowBackground(focused, selected) }, disabled && { opacity: 0.5 }]}
		>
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
	const scrollRetryRef = useRef<{ index: number; attempts: number } | null>(null);
	// The index a scheduled animation frame may still retry; a new focus target cancels it.
	const pendingRetryIndexRef = useRef<number | null>(null);
	const renderItem = useCallback<ListRenderItem<TvPlayerPanelOption>>(
		({ item }) => (
			<PanelRow
				label={item.label}
				selected={item.selected}
				disabled={item.disabled}
				focused={focusedId === optionFocusId(item.key)}
				onSelect={item.onSelect}
			/>
		),
		[focusedId],
	);
	useEffect(() => {
		if (focusedId === null || focusedId === scrolledToRef.current) return;
		const index = options.findIndex((option) => optionFocusId(option.key) === focusedId);
		if (index < 0) return;
		scrolledToRef.current = focusedId;
		scrollRetryRef.current = null;
		pendingRetryIndexRef.current = null;
		listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
	}, [focusedId, options]);
	return (
		<View style={styles.panel}>
			<TvText variant="heading" accessibilityRole="header">
				{title}
			</TvText>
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
					const retry = scrollRetryRef.current;
					const attempts = retry?.index === index ? retry.attempts : 0;
					if (attempts >= MAX_PANEL_SCROLL_RETRIES) return;
					scrollRetryRef.current = { index, attempts: attempts + 1 };
					const offset = panelScrollOffset(index, averageItemLength, tvMetrics.gap, LIST_PADDING_TOP);
					listRef.current?.scrollToOffset({ offset, animated: true });
					// The offset scroll brings the target into the render window; retry once it has laid out.
					pendingRetryIndexRef.current = index;
					requestAnimationFrame(() => {
						if (pendingRetryIndexRef.current !== index) return;
						pendingRetryIndexRef.current = null;
						listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
					});
				}}
				contentContainerStyle={styles.list}
				renderItem={renderItem}
			/>
		</View>
	);
}
