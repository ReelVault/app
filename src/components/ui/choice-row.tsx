import { FlatList, StyleSheet, View } from "react-native";
import { layout, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { AppText } from "./app-text";
import { Chip } from "./chip";

const styles = StyleSheet.create({
	wrap: {
		gap: spacing.sm,
	},
	label: {
		paddingHorizontal: layout.screenX,
	},
	row: {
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
	label: string;
	options: ReadonlyArray<ChoiceOption<T>>;
	selected: T;
	onSelect: (key: T) => void;
}

export function ChoiceRow<T extends string>({ label, options, selected, onSelect }: ChoiceRowProps<T>) {
	const { colors } = useTheme();
	return (
		<View style={styles.wrap}>
			<AppText variant="caption" color={colors.textMuted} style={styles.label}>
				{label}
			</AppText>
			<FlatList
				horizontal
				data={options}
				keyExtractor={(option) => option.key}
				showsHorizontalScrollIndicator={false}
				contentContainerStyle={styles.row}
				ItemSeparatorComponent={Separator}
				renderItem={({ item }) => <Chip label={item.label} selected={item.key === selected} onPress={() => onSelect(item.key)} />}
			/>
		</View>
	);
}
