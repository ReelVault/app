import { Image } from "expo-image";
import { memo } from "react";
import { View } from "react-native";
import type { MediaCardModel } from "@/components/browse/media-card";
import { TvFocusable } from "./tv-focusable";
import { TvText } from "./tv-text";
import { tvColors, tvMetrics } from "./tv-theme";

export type TvCardShape = "poster" | "landscape";

type TvCardItem = Pick<MediaCardModel, "id" | "title" | "posterUrl" | "backdropUrl" | "progressPercent"> & {
	subtitle?: string;
};

export interface TvCardProps {
	item: TvCardItem;
	shape?: TvCardShape;
	onPress: () => void;
	onFocus?: () => void;
	showTitle?: boolean;
}

function tvCardSize(shape: TvCardShape) {
	return shape === "poster"
		? { width: tvMetrics.posterWidth, height: tvMetrics.posterHeight }
		: { width: tvMetrics.landscapeWidth, height: tvMetrics.landscapeHeight };
}

export const TvCard = memo(function TvCard({ item, shape = "poster", onPress, onFocus, showTitle = true }: TvCardProps) {
	const { width, height } = tvCardSize(shape);
	const uri = shape === "landscape" ? (item.backdropUrl ?? item.posterUrl) : item.posterUrl;
	const progress = item.progressPercent;
	return (
		<View style={{ width }}>
			<TvFocusable onPress={onPress} onFocus={onFocus} accessibilityLabel={item.title}>
				<View style={{ width, height, borderRadius: tvMetrics.radius, overflow: "hidden", backgroundColor: tvColors.surface }}>
					{uri !== undefined && (
						<Image
							source={{ uri }}
							style={{ width, height }}
							contentFit="cover"
							transition={{ duration: 150, skipOnCacheHit: "all" }}
							recyclingKey={item.id}
							cachePolicy="memory-disk"
							allowDownscaling
							priority="low"
						/>
					)}
					{progress !== undefined && progress > 0 && (
						<View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 4, backgroundColor: "rgba(255,255,255,0.25)" }}>
							<View style={{ width: `${Math.min(100, progress)}%`, height: 4, backgroundColor: tvColors.accent }} />
						</View>
					)}
				</View>
			</TvFocusable>
			{showTitle && (
				<TvText variant="caption" numberOfLines={1} style={{ marginTop: 6, color: tvColors.textSecondary }}>
					{item.title}
				</TvText>
			)}
			{showTitle && item.subtitle !== undefined && (
				<TvText variant="caption" numberOfLines={1} style={{ color: tvColors.textMuted }}>
					{item.subtitle}
				</TvText>
			)}
		</View>
	);
});
