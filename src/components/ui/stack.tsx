import { View, type ViewProps } from "react-native";
import { spacing } from "@/lib/theme";

interface StackProps extends ViewProps {
	gap?: keyof typeof spacing;
	align?: "flex-start" | "center" | "flex-end" | "stretch" | "baseline";
	justify?: "flex-start" | "center" | "flex-end" | "space-between";
}

export function Stack({ gap, align, justify, style, ...props }: StackProps) {
	return (
		<View
			style={[
				{
					gap: gap === undefined ? undefined : spacing[gap],
					alignItems: align,
					justifyContent: justify,
				},
				style,
			]}
			{...props}
		/>
	);
}
