import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { ProgressBar } from "@/components/ui/progress-bar";
import { t } from "@/i18n/messages";
import { fontFamily } from "@/lib/fonts";
import type { MediaCardItem } from "@/lib/media-images";
import { radius, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const CARD_WIDTH = 116;
const CARD_HEIGHT = 174;

const styles = StyleSheet.create({
	container: {
		gap: spacing.xs,
	},
	containerFixed: {
		width: CARD_WIDTH,
	},
	containerFluid: {
		width: "100%",
	},
	posterWrap: {
		borderRadius: radius.sm,
		overflow: "hidden",
	},
	posterFixed: {
		width: CARD_WIDTH,
		height: CARD_HEIGHT,
	},
	posterFluid: {
		width: "100%",
		aspectRatio: CARD_WIDTH / CARD_HEIGHT,
	},
	posterFallback: {
		flex: 1,
		alignItems: "center",
		justifyContent: "center",
	},
	title: {
		fontSize: typography.label,
		lineHeight: 15,
	},
	dimmed: {
		opacity: 0.45,
	},
	pressed: {
		opacity: 0.8,
		transform: [{ scale: 0.98 }],
	},
	badge: {
		position: "absolute",
		bottom: 0,
		left: 0,
		right: 0,
		alignItems: "center",
	},
	badgeText: {
		fontFamily: fontFamily.strong,
	},
	badgeChip: {
		paddingHorizontal: spacing.sm,
		paddingVertical: spacing.xs,
		borderTopLeftRadius: radius.sm,
		borderTopRightRadius: radius.sm,
	},
	progress: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
	},
});

export interface MediaCardModel extends MediaCardItem {
	isCurrent?: boolean;
	progressPercent?: number;
}

interface MediaCardProps {
	item: MediaCardModel;
	onPress: () => void;
	fluid?: boolean;
}

function newContentLabel(kind: MediaCardItem["newContent"]): string | null {
	if (kind === "episodes") return t().badgeNewSeason();
	if (kind === "title") return t().badgeRecentlyAdded();
	return null;
}

export function MediaCard({ item, onPress, fluid = false }: MediaCardProps) {
	const { colors } = useTheme();
	const isCurrent = item.isCurrent === true;
	const badgeLabel = newContentLabel(item.newContent);
	const [failedPosterUrl, setFailedPosterUrl] = useState<string>();
	const failed = item.posterUrl !== undefined && failedPosterUrl === item.posterUrl;
	const year = item.releaseDate ? item.releaseDate.slice(0, 4) : null;
	return (
		<AppPressable
			style={({ pressed }) => [
				styles.container,
				fluid ? styles.containerFluid : styles.containerFixed,
				pressed && styles.pressed,
				isCurrent && styles.dimmed,
			]}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={`${item.title}${year ? `, ${year}` : ""}`}
		>
			<View style={[styles.posterWrap, fluid ? styles.posterFluid : styles.posterFixed, { backgroundColor: colors.surfaceElevated }]}>
				{item.posterUrl && !failed ? (
					<Image
						source={{ uri: item.posterUrl }}
						style={StyleSheet.absoluteFill}
						contentFit="cover"
						transition={150}
						recyclingKey={item.id}
						onError={() => setFailedPosterUrl(item.posterUrl)}
					/>
				) : (
					<View style={styles.posterFallback}>
						<AppText variant="heading" color={colors.textMuted}>
							{item.title.charAt(0).toUpperCase()}
						</AppText>
					</View>
				)}
				{badgeLabel !== null ? (
					<View style={styles.badge}>
						<View style={[styles.badgeChip, { backgroundColor: colors.accent }]}>
							<AppText variant="caption" color={colors.onAccent} style={styles.badgeText}>
								{badgeLabel}
							</AppText>
						</View>
					</View>
				) : null}
				{item.progressPercent !== undefined ? (
					<View style={styles.progress}>
						<ProgressBar percent={item.progressPercent} />
					</View>
				) : null}
			</View>
			<View>
				<AppText numberOfLines={2} style={styles.title}>
					{item.title}
				</AppText>
				{year ? <AppText variant="caption">{year}</AppText> : null}
			</View>
		</AppPressable>
	);
}
