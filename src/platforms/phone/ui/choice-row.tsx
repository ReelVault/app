import { FlatList, StyleSheet, View } from "react-native";
import { spacing } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";
import { Stack } from "@/common/ui/stack";
import { Chip } from "./chip";

const styles = StyleSheet.create({
	separator: {
		width: spacing.sm,
	},
});

const Separator = () => <View style={styles.separator} />;

export interface ChoiceOption<T extends string> {
	key: T;
	label: string;
}

interface ChoiceRowProps<T extends string> {
	label?: string;
	options: ReadonlyArray<ChoiceOption<T>>;
	selected: T;
	onSelect: (key: T) => void;
}

export function ChoiceRow<T extends string>({ label, options, selected, onSelect }: ChoiceRowProps<T>) {
	const { colors } = useTheme();
	return (
		<Stack gap="sm">
			{label !== undefined ? (
				<AppText variant="caption" color={colors.textMuted}>
					{label}
				</AppText>
			) : null}
			<FlatList
				horizontal
				data={options}
				keyExtractor={(option) => option.key}
				showsHorizontalScrollIndicator={false}
				ItemSeparatorComponent={Separator}
				renderItem={({ item }) => <Chip label={item.label} selected={item.key === selected} onPress={() => onSelect(item.key)} />}
			/>
		</Stack>
	);
}
