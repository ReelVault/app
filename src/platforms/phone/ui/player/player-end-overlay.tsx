import FastForward from "lucide-react-native/icons/fast-forward";
import type { ReactNode } from "react";
import { View } from "react-native";
import { t } from "@/common/i18n/messages";
import { iconSize, overlay } from "@/common/lib/theme";
import { AppText } from "@/common/ui/app-text";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { playerStyles } from "./player-styles";

export function PlayerEndOverlay({
	nextEpisode,
	onNext,
	onClose,
	onReplay,
}: {
	nextEpisode: { mediaFileId: string } | null;
	onNext: () => void;
	onClose: () => void;
	onReplay: () => void;
}): ReactNode {
	const hasNext = nextEpisode !== null;
	return (
		<View style={playerStyles.endOverlay}>
			<AppText variant="heading">{hasNext ? t().playerEndedTitle() : t().playerEndedMovie()}</AppText>
			<View style={playerStyles.endActions}>
				{hasNext ? (
					<AppButton label={t().playerNextEpisode()} icon={<FastForward size={iconSize.sm} color={overlay.white} />} onPress={onNext} />
				) : (
					<AppButton label={t().playerReplay()} onPress={onReplay} />
				)}
				<AppButton label={t().goBack()} variant="ghost" onPress={onClose} />
			</View>
		</View>
	);
}
