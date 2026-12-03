import { View, type ViewProps, type ViewStyle } from "react-native";
import { spacing } from "@/lib/theme";

interface RowOptions {
	gap?: keyof typeof spacing;
	align?: "flex-start" | "center" | "flex-end" | "stretch" | "baseline";
	justify?: "flex-start" | "center" | "flex-end" | "space-between";
	wrap?: boolean;
}

interface RowProps extends ViewProps, RowOptions {}

export function rowStyle({ gap, align, justify, wrap = false }: RowOptions): ViewStyle {
	return {
		flexDirection: "row",
		gap: gap === undefined ? undefined : spacing[gap],
		alignItems: align,
		justifyContent: justify,
		flexWrap: wrap ? "wrap" : undefined,
	};
}

export function Row({ gap, align, justify, wrap, style, ...props }: RowProps) {
	return <View style={[rowStyle({ gap, align, justify, wrap }), style]} {...props} />;
}
