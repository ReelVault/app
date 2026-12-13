import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { t } from "@/common/i18n/messages";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { playerStyles } from "./player-styles";

export function CenterToggle({ paused, accent, onPress }: { paused: boolean; accent: string; onPress: () => void }): ReactNode {
	return (
		<View style={playerStyles.centerWrap} pointerEvents="box-none">
			<AppPressable
				style={[playerStyles.centerButton, { borderColor: accent }]}
				onPress={onPress}
				accessibilityLabel={paused ? t().playerPlayLabel() : t().playerPauseLabel()}
				accessibilityState={{ selected: paused }}
			>
				<Text style={playerStyles.centerGlyph}>{paused ? "▶" : "❚❚"}</Text>
			</AppPressable>
		</View>
	);
}
