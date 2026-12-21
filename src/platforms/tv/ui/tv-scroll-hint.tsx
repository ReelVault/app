import ChevronDown from "lucide-react-native/icons/chevron-down";
import { View } from "react-native";

import { tvColors, tvMetrics, tvSize } from "./tokens";

const ICON_SIZE = tvSize(32);

/** Bottom-centre arrow on a fullscreen hero: there is more below. */
export function TvScrollHint() {
	return (
		<View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: tvMetrics.safeBottom / 2, alignItems: "center" }}>
			<ChevronDown size={ICON_SIZE} color={tvColors.textSecondary} />
		</View>
	);
}
