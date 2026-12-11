import { View } from "react-native";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

const SKELETON_CARD_KEYS = ["card-1", "card-2", "card-3", "card-4", "card-5", "card-6"] as const;

export function TvHomeSkeleton({ heroHeight }: { heroHeight: number }) {
	return (
		<View style={{ flex: 1, backgroundColor: tvColors.background }}>
			<View style={{ height: heroHeight, backgroundColor: tvColors.surface }} />
			<View style={{ flexDirection: "row", gap: tvMetrics.gap, paddingLeft: tvMetrics.contentX, marginTop: 40 }}>
				{SKELETON_CARD_KEYS.map((key) => (
					<View
						key={key}
						style={{
							width: tvMetrics.landscapeWidth,
							height: tvMetrics.landscapeHeight,
							borderRadius: tvMetrics.radius,
							backgroundColor: tvColors.surface,
						}}
					/>
				))}
			</View>
		</View>
	);
}

export function TvHomeMessage({ text, actionLabel, onAction }: { text: string; actionLabel?: string; onAction?: () => void }) {
	return (
		<View
			style={{
				flex: 1,
				alignItems: "center",
				justifyContent: "center",
				gap: 24,
				paddingHorizontal: tvMetrics.safeX,
				backgroundColor: tvColors.background,
			}}
		>
			<TvText variant="heading" style={{ textAlign: "center" }}>
				{text}
			</TvText>
			{actionLabel !== undefined && onAction !== undefined && <TvButton label={actionLabel} primary onPress={onAction} />}
		</View>
	);
}
