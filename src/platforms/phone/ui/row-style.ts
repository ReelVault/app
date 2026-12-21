import type { ViewStyle } from "react-native";

import { type FlexOptions, flexStyle } from "@/platforms/phone/ui/flex-style";

export function rowStyle(options: FlexOptions): ViewStyle {
	return { flexDirection: "row", ...flexStyle(options) };
}
