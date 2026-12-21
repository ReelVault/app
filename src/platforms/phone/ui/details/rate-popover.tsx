import Heart from "lucide-react-native/icons/heart";
import ThumbsDown from "lucide-react-native/icons/thumbs-down";
import ThumbsUp from "lucide-react-native/icons/thumbs-up";
import type { ComponentType, ReactNode } from "react";
import { View } from "react-native";

import { useTheme } from "@/common/lib/theme-context";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";
import { Dialog } from "@/platforms/phone/ui/dialog";
import { iconSize } from "@/platforms/phone/ui/tokens";

export interface RatingOption {
	value: number;
	Icon: ComponentType<{ size?: number; color?: string }>;
	label: string;
}

export function RateIcon({ rating, color }: { rating: number | null; color: string }): ReactNode {
	if (rating === 0) return <ThumbsDown size={iconSize.lg} color={color} />;
	if (rating === 2) return <Heart size={iconSize.lg} color={color} />;
	return <ThumbsUp size={iconSize.lg} color={color} />;
}

export function RatePopover({
	options,
	current,
	busy,
	onPick,
	onClose,
}: {
	options: RatingOption[];
	current: number | null;
	busy: boolean;
	onPick: (value: number) => void;
	onClose: () => void;
}): ReactNode {
	const { colors } = useTheme();
	return (
		<Dialog onClose={onClose}>
			<View style={detailsStyles.ratingRow}>
				{options.map(({ value, Icon, label }) => (
					<AppPressable
						key={value}
						accessibilityRole="button"
						accessibilityLabel={label}
						accessibilityState={{ selected: current === value }}
						disabled={busy}
						onPress={() => onPick(value)}
						style={detailsStyles.ratingItem}
					>
						<Icon size={iconSize.xl} color={current === value ? colors.accent : colors.textPrimary} />
						<AppText variant="caption" color={current === value ? colors.accent : colors.textPrimary}>
							{label}
						</AppText>
					</AppPressable>
				))}
			</View>
		</Dialog>
	);
}
