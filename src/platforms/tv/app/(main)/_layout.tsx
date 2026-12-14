import { Slot } from "expo-router";
import { View } from "react-native";
import { tvColors } from "@/platforms/tv/ui/tv-theme";

/** The root stack's guard covers "(main)"; this layout only provides the background. */
export default function TvMainLayout() {
	return (
		<View style={{ flex: 1, backgroundColor: tvColors.background }}>
			<Slot />
		</View>
	);
}
