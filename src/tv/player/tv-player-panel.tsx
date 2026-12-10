import Check from "lucide-react-native/icons/check";
import type { ReactNode } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/tv/ui/tv-theme";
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

function PanelRow({ option, focused }: { option: TvPlayerPanelOption; focused: boolean }): ReactNode {
	const foreground = focused ? tvColors.focusText : tvColors.textPrimary;
	return (
		<View style={[styles.row, { backgroundColor: rowBackground(focused, option.selected) }]}>
			<View style={styles.check}>{option.selected ? <Check size={CHECK_SIZE} color={foreground} /> : null}</View>
			<TvText variant="label" color={foreground} style={styles.label}>
				{option.label}
			</TvText>
		</View>
	);
}

export function TvPlayerPanel({ title, options, focusedId }: TvPlayerPanelProps): ReactNode {
	return (
		<View style={styles.panel}>
			<TvText variant="heading">{title}</TvText>
			<FlatList
				data={options}
				extraData={focusedId}
				keyExtractor={(option) => option.key}
				initialNumToRender={options.length}
				contentContainerStyle={styles.list}
				renderItem={({ item }) => <PanelRow option={item} focused={focusedId === optionFocusId(item.key)} />}
			/>
		</View>
	);
}
