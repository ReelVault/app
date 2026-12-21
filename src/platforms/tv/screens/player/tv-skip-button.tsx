import SkipForward from "lucide-react-native/icons/skip-forward";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { t } from "@/common/i18n/messages";
import { tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";

import { TvPlayerPillButton } from "./tv-player-buttons";
import { TV_FOCUS } from "./tv-player-focus";

const RAISED_BOTTOM = tvSize(210);
const LOWERED_BOTTOM = tvSize(48);

export interface TvSkipPromptsProps {
	skipVisible: boolean;
	nextVisible: boolean;
	raised: boolean;
	focusedId: string | null;
	onActivate: (focusId: string) => void;
}

const styles = StyleSheet.create({
	prompts: {
		position: "absolute",
		right: tvMetrics.safeX,
		flexDirection: "row",
		alignItems: "center",
		gap: tvMetrics.gap,
	},
});

export function TvSkipPrompts({ skipVisible, nextVisible, raised, focusedId, onActivate }: TvSkipPromptsProps): ReactNode {
	if (!(skipVisible || nextVisible)) return null;
	return (
		<View pointerEvents="box-none" style={[styles.prompts, { bottom: raised ? RAISED_BOTTOM : LOWERED_BOTTOM }]}>
			{skipVisible ? (
				<TvPlayerPillButton
					primary
					focused={focusedId === TV_FOCUS.skip}
					icon={SkipForward}
					label={t().playerSkip()}
					onActivate={() => onActivate(TV_FOCUS.skip)}
				/>
			) : null}
			{nextVisible ? (
				<TvPlayerPillButton
					primary={!skipVisible}
					focused={focusedId === TV_FOCUS.promptNext}
					icon={SkipForward}
					label={t().playerNextEpisode()}
					onActivate={() => onActivate(TV_FOCUS.promptNext)}
				/>
			) : null}
		</View>
	);
}
