import { View, type ViewProps, type ViewStyle } from "react-native";
import { type FlexOptions, flexStyle } from "@/components/ui/flex-style";

type RowProps = ViewProps & FlexOptions;

export function rowStyle(options: FlexOptions): ViewStyle {
	return { flexDirection: "row", ...flexStyle(options) };
}

export function Row({ gap, align, justify, wrap, style, ...props }: RowProps) {
	return <View style={[rowStyle({ gap, align, justify, wrap }), style]} {...props} />;
}
