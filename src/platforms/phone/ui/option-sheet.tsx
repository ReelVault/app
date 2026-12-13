import { FlatList, StyleSheet } from "react-native";
import { layout, radius, spacing } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";
import { rowStyle } from "@/common/ui/row-style";
import { AppPressable } from "./app-pressable";
import { Dialog } from "./dialog";

const styles = StyleSheet.create({
	list: {
		maxHeight: 420,
	},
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
	onPress: () => void;
}

interface OptionSheetProps {
	title: string;
	options: readonly SheetOption[];
	onClose: () => void;
	initialIndex?: number;
}

export function OptionSheet({ title, options, onClose, initialIndex }: OptionSheetProps) {
	const { colors } = useTheme();
	return (
		<Dialog onClose={onClose}>
			<AppText variant="heading">{title}</AppText>
			<FlatList
				data={options}
				keyExtractor={(option) => option.key}
				style={styles.list}
				initialScrollIndex={initialIndex}
				getItemLayout={
					initialIndex === undefined
						? undefined
						: (_data, index) => ({ length: layout.touchTarget, offset: layout.touchTarget * index, index })
				}
				renderItem={({ item: option }) => (
					<AppPressable
						style={[styles.option, option.selected && { backgroundColor: colors.surface }]}
						onPress={option.onPress}
						accessibilityState={{ selected: option.selected }}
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
