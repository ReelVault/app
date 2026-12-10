import { View, type ViewProps } from "react-native";
import type { FlexOptions } from "@/components/ui/flex-style";
import { rowStyle } from "@/components/ui/row-style";

type RowProps = ViewProps & FlexOptions;

export function Row({ gap, align, justify, wrap, style, ...props }: RowProps) {
	return <View style={[rowStyle({ gap, align, justify, wrap }), style]} {...props} />;
}
