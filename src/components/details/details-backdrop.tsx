import type { MetadataDetailsViewResponse } from "@reelvault/sdk/common";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Star from "lucide-react-native/icons/star";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { detailsStyles } from "@/components/details/details-styles";
import { AppBar } from "@/components/ui/app-bar";
import { AppText } from "@/components/ui/app-text";
import { t } from "@/i18n/messages";
import { iconSize } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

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
	metadata: MetadataDetailsViewResponse["metadata"];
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
				<Image source={{ uri: backdropUrl ?? posterUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
				<LinearGradient
					colors={["rgba(12,12,12,0.3)", "rgba(12,12,12,0.15)", "rgba(12,12,12,0.7)", colors.background]}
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
