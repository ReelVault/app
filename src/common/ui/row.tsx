import { View, type ViewProps } from "react-native";
import type { FlexOptions } from "@/common/ui/flex-style";
import { rowStyle } from "@/common/ui/row-style";

type RowProps = ViewProps & FlexOptions;

export function Row({ gap, align, justify, wrap, style, ...props }: RowProps) {
	return <View style={[rowStyle({ gap, align, justify, wrap }), style]} {...props} />;
}
