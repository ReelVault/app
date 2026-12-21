import { View, type ViewProps } from "react-native";

import { type FlexOptions, flexStyle } from "@/platforms/phone/ui/flex-style";

type StackProps = ViewProps & Pick<FlexOptions, "gap" | "align" | "justify">;

export function Stack({ gap, align, justify, style, ...props }: StackProps) {
	return <View style={[flexStyle({ gap, align, justify }), style]} {...props} />;
}
