import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Star from "lucide-react-native/icons/star";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { DetailsMetadata } from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { iconSize } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";

export function DetailsBackdrop({
	metadata,
	year,
	durationMinutes,
	durationLabel,
	backdropUrl,
	posterUrl,
	windowHeight,
	onBack,
}: {
	metadata: DetailsMetadata;
	year: string;
	durationMinutes: number | null;
	durationLabel: string;
	backdropUrl: string | undefined;
	posterUrl: string | undefined;
	windowHeight: number;
	onBack: () => void;
}): ReactNode {
	const { colors } = useTheme();
	return (
		<>
			<View style={[detailsStyles.backdrop, { height: windowHeight * 0.45 }]}>
				<Image
					source={{ uri: backdropUrl ?? posterUrl }}
					style={StyleSheet.absoluteFill}
					contentFit="cover"
					transition={200}
					cachePolicy="memory-disk"
					priority="high"
				/>
				<LinearGradient
					colors={["rgba(6,6,6,0.3)", "rgba(6,6,6,0.15)", "rgba(6,6,6,0.7)", colors.background]}
					locations={[0, 0.35, 0.7, 1]}
					style={detailsStyles.backdropGradient}
				/>
				<View style={detailsStyles.backdropContent}>
					<AppText style={detailsStyles.title} numberOfLines={2}>
						{metadata.title}
					</AppText>
					<View style={detailsStyles.metaRow}>
						<AppText style={detailsStyles.meta}>{year}</AppText>
						{metadata.type === "movie" && durationMinutes !== null ? <AppText style={detailsStyles.meta}>{durationLabel}</AppText> : null}
						{metadata.rating.avgScore > 0 ? (
							<View style={detailsStyles.ratingMeta}>
								<Star size={iconSize.xs} color={colors.warning} />
								<AppText style={detailsStyles.meta}>{metadata.rating.avgScore.toFixed(1)}</AppText>
							</View>
						) : null}
						<AppText style={detailsStyles.meta}>{metadata.type === "tv_show" ? t().metaSeries() : t().metaMovie()}</AppText>
					</View>
				</View>
			</View>
			<AppBar title="" onBack={onBack} style={detailsStyles.backAppBar} />
		</>
	);
}
