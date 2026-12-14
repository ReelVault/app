import { Image } from "expo-image";
import { memo } from "react";
import { StyleSheet, View } from "react-native";
import type { MediaCardModel } from "@/common/features/browse/media-card-model";
import { t } from "@/common/i18n/messages";
import { TvFocusable } from "./tv-focusable";
import { TvText } from "./tv-text";
import { tvColors, tvMetrics } from "./tv-theme";

export type TvCardShape = "poster" | "landscape";

type TvCardItem = Pick<MediaCardModel, "id" | "title" | "posterUrl" | "backdropUrl" | "progressPercent" | "rank" | "newContent"> & {
	subtitle?: string;
	disabled?: boolean;
};

export interface TvCardProps {
	item: TvCardItem;
	shape?: TvCardShape;
	onPress: () => void;
	onFocus?: () => void;
	showTitle?: boolean;
}

const styles = StyleSheet.create({
	imageContainer: {
		borderRadius: tvMetrics.radius,
		overflow: "hidden",
		backgroundColor: tvColors.surface,
	},
	progressTrack: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		height: 4,
		backgroundColor: "rgba(255,255,255,0.25)",
	},
	progressFill: {
		height: 4,
		backgroundColor: tvColors.accent,
	},
	title: {
		marginTop: 6,
		color: tvColors.textSecondary,
	},
	subtitle: {
		color: tvColors.textMuted,
	},
	ribbonRow: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		alignItems: "center",
	},
	ribbon: {
		paddingHorizontal: 7,
		paddingVertical: 3,
		borderTopLeftRadius: tvMetrics.radius,
		borderTopRightRadius: tvMetrics.radius,
		backgroundColor: tvColors.accent,
	},
	ribbonText: {
		fontSize: 10,
		fontWeight: "700",
		textTransform: "uppercase",
	},
	rankBadge: {
		position: "absolute",
		top: 8,
		left: 8,
		paddingHorizontal: 8,
		paddingVertical: 3,
		borderRadius: tvMetrics.radius,
		backgroundColor: tvColors.accent,
	},
});

function tvCardSize(shape: TvCardShape) {
	return shape === "poster"
		? { width: tvMetrics.posterWidth, height: tvMetrics.posterHeight }
		: { width: tvMetrics.landscapeWidth, height: tvMetrics.landscapeHeight };
}

function newContentLabel(kind: TvCardItem["newContent"]): string | undefined {
	if (kind === "episodes") return t().badgeNewSeason();
	return kind === "title" ? t().badgeRecentlyAdded() : undefined;
}

export const TvCard = memo(function TvCard({ item, shape = "poster", onPress, onFocus, showTitle = true }: TvCardProps) {
	const { width, height } = tvCardSize(shape);
	const uri = shape === "landscape" ? (item.backdropUrl ?? item.posterUrl) : item.posterUrl;
	const progress = item.progressPercent;
	const rankLabel = item.rank === undefined ? undefined : `#${item.rank}`;
	const ribbonLabel = newContentLabel(item.newContent);
	return (
		<View style={{ width }}>
			<TvFocusable scale={1} onPress={onPress} onFocus={onFocus} disabled={item.disabled} accessibilityLabel={item.title}>
				<View style={[styles.imageContainer, { width, height }]}>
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
					{ribbonLabel !== undefined && (
						<View style={styles.ribbonRow}>
							<View style={styles.ribbon}>
								<TvText variant="caption" numberOfLines={1} color={tvColors.onAccent} style={styles.ribbonText}>
									{ribbonLabel}
								</TvText>
							</View>
						</View>
					)}
					{progress !== undefined && progress > 0 && (
						<View style={styles.progressTrack}>
							<View style={[styles.progressFill, { width: `${Math.min(100, progress)}%` }]} />
						</View>
					)}
					{rankLabel !== undefined && (
						<View style={styles.rankBadge}>
							<TvText variant="caption" color={tvColors.onAccent}>
								{rankLabel}
							</TvText>
						</View>
					)}
				</View>
			</TvFocusable>
			{showTitle && (
				<TvText variant="caption" numberOfLines={1} style={styles.title}>
					{item.title}
				</TvText>
			)}
			{showTitle && item.subtitle !== undefined && (
				<TvText variant="caption" numberOfLines={1} style={styles.subtitle}>
					{item.subtitle}
				</TvText>
			)}
		</View>
	);
});
