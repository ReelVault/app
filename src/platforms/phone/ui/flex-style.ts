import type { ViewStyle } from "react-native";

import { spacing } from "@/platforms/phone/ui/tokens";

export interface FlexOptions {
	gap?: keyof typeof spacing;
	align?: "flex-start" | "center" | "flex-end" | "stretch" | "baseline";
	justify?: "flex-start" | "center" | "flex-end" | "space-between";
	wrap?: boolean;
}

export function flexStyle({ gap, align, justify, wrap = false }: FlexOptions): ViewStyle {
	return {
		gap: gap === undefined ? undefined : spacing[gap],
		alignItems: align,
		justifyContent: justify,
		flexWrap: wrap ? "wrap" : undefined,
	};
}
