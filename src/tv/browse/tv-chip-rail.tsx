import { FlatList, StyleSheet, View } from "react-native";
import { TvButton } from "@/tv/ui/tv-button";
import { TvText } from "@/tv/ui/tv-text";

const LABEL_WIDTH = 96;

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
	return (
		<View style={styles.row}>
			<TvText variant="body" style={styles.label}>
				{label}
			</TvText>
			<FlatList
				horizontal
				data={options}
				extraData={value}
				keyExtractor={(option) => option.value}
				initialNumToRender={options.length}
				showsHorizontalScrollIndicator={false}
				style={styles.scroll}
				contentContainerStyle={styles.chips}
				renderItem={({ item }) => <TvButton label={item.label} primary={item.value === value} onPress={() => onChange(item.value)} />}
			/>
		</View>
	);
}
