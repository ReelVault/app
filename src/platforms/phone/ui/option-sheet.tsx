import { type ReactNode, useRef } from "react";
import { FlatList, StyleSheet, useWindowDimensions } from "react-native";

import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/platforms/phone/ui/app-text";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { layout, radius, spacing } from "@/platforms/phone/ui/tokens";

import { AppPressable } from "./app-pressable";
import { Dialog } from "./dialog";
import { sheetListMaxHeight } from "./sheet-layout";

const styles = StyleSheet.create({
	option: {
		...rowStyle({ gap: "md", align: "center", justify: "space-between" }),
		minHeight: layout.touchTarget,
		paddingHorizontal: spacing.md,
		borderRadius: radius.md,
	},
	label: {
		flex: 1,
	},
});

export interface SheetOption {
	key: string;
	label: string;
	detail?: string;
	selected: boolean;
	disabled?: boolean;
	onPress: () => void;
}

interface OptionSheetProps {
	title: string;
	options: readonly SheetOption[];
	onClose: () => void;
	initialIndex?: number;
	header?: ReactNode;
}

export function OptionSheet({ title, options, onClose, initialIndex, header }: OptionSheetProps) {
	const { colors } = useTheme();
	const { height: windowHeight } = useWindowDimensions();
	const listRef = useRef<FlatList<SheetOption>>(null);
	return (
		<Dialog onClose={onClose}>
			<AppText variant="heading">{title}</AppText>
			{header}
			<FlatList
				ref={listRef}
				data={options}
				keyExtractor={(option) => option.key}
				style={{ maxHeight: sheetListMaxHeight(windowHeight) }}
				initialScrollIndex={initialIndex}
				getItemLayout={
					initialIndex === undefined
						? undefined
						: (_data, index) => ({ length: layout.touchTarget, offset: layout.touchTarget * index, index })
				}
				onScrollToIndexFailed={(info) => {
					// getItemLayout can underestimate rows at large system font scales; fall back to
					// an offset estimated from the measured average row length.
					const index = Math.min(Math.max(info.index, 0), Math.max(options.length - 1, 0));
					listRef.current?.scrollToOffset({ offset: info.averageItemLength * index, animated: false });
				}}
				renderItem={({ item: option }) => (
					<AppPressable
						style={[styles.option, option.selected && { backgroundColor: colors.surface }, option.disabled && { opacity: 0.5 }]}
						disabled={option.disabled}
						onPress={option.onPress}
						accessibilityState={{ selected: option.selected, disabled: option.disabled === true }}
					>
						<AppText style={[styles.label, option.selected && { color: colors.accent }]} numberOfLines={1}>
							{option.label}
						</AppText>
						{option.detail !== undefined ? <AppText variant="caption">{option.detail}</AppText> : null}
					</AppPressable>
				)}
			/>
		</Dialog>
	);
}
