import { FlatList, StyleSheet, View } from "react-native";
import { Stack } from "@/components/ui/stack";
import { layout, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { AppText } from "./app-text";
import { Chip } from "./chip";

const styles = StyleSheet.create({
	inset: {
		paddingHorizontal: layout.screenX,
	},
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
	flush?: boolean;
}

export function ChoiceRow<T extends string>({ label, options, selected, onSelect, flush = false }: ChoiceRowProps<T>) {
	const { colors } = useTheme();
	const inset = flush ? undefined : styles.inset;
	return (
		<Stack gap="sm">
			{label !== undefined ? (
				<AppText variant="caption" color={colors.textMuted} style={inset}>
					{label}
				</AppText>
			) : null}
			<FlatList
				horizontal
				data={options}
				keyExtractor={(option) => option.key}
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={inset}
				ItemSeparatorComponent={Separator}
				renderItem={({ item }) => <Chip label={item.label} selected={item.key === selected} onPress={() => onSelect(item.key)} />}
			/>
		</Stack>
	);
}
