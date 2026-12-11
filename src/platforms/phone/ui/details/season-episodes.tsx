import type { MetadataDetailsViewResponse } from "@reelvault/sdk/common";
import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import Play from "lucide-react-native/icons/play";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { episodeProgress, firstPlayableFile } from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { resolveImageUrl } from "@/common/lib/media-images";
import { iconSize, layout, overlay } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";

export function SeasonEpisodes({
	data,
	selectedSeasonIndex,
	onSelectSeason,
	serverUrl,
	onOpenEpisode,
}: {
	data: MetadataDetailsViewResponse;
	selectedSeasonIndex: number;
	onSelectSeason: (index: number) => void;
	serverUrl: string | undefined;
	onOpenEpisode: (mediaFileId: string) => void;
}): ReactNode {
	const { colors } = useTheme();
	if (data.metadata.type !== "tv_show" || data.seasons.length === 0) return null;
	const selectedSeason = data.seasons.at(selectedSeasonIndex) ?? data.seasons[0];
	const seasonChipActive = { backgroundColor: colors.accent, borderColor: colors.accent };
	const seasonChipTextActive = { color: colors.onAccent };
	return (
		<View style={detailsStyles.season}>
			<AppText variant="heading">{t().detailsEpisodes()}</AppText>
			{data.seasons.length > 1 ? (
				<FlashList
					horizontal
					showsHorizontalScrollIndicator={false}
					style={detailsStyles.seasonChips}
					data={data.seasons}
					keyExtractor={(season) => season.id}
					renderItem={({ item: season, index }) => {
						const active = index === selectedSeasonIndex;
						return (
							<AppPressable
								style={[detailsStyles.seasonChip, active && seasonChipActive, !active && { borderColor: colors.border }]}
								onPress={() => onSelectSeason(index)}
							>
								<AppText style={[detailsStyles.seasonChipText, active && seasonChipTextActive]}>
									{t().detailsSeasonNumber(season.seasonNumber)}
								</AppText>
							</AppPressable>
						);
					}}
				/>
			) : null}
			{selectedSeason.episodes.map((episode) => {
				const defaultFile = firstPlayableFile(episode.mediaFiles);
				const progressInfo = episodeProgress(episode.id, data.userState.progress);
				const episodeLabel = `${episode.episodeNumber}. ${episode.title ?? t().detailsEpisodeLabel(episode.episodeNumber, null)}`;
				return (
					<AppPressable
						key={episode.id}
						style={detailsStyles.episode}
						disabled={defaultFile === undefined}
						onPress={() => {
							if (defaultFile !== undefined) onOpenEpisode(defaultFile.id);
						}}
					>
						<View style={[detailsStyles.episodeThumb, { backgroundColor: colors.surfaceElevated }]}>
							{episode.imageId !== null ? (
								<Image
									source={{ uri: resolveImageUrl(serverUrl, episode.imageId, { width: 300 }) }}
									style={StyleSheet.absoluteFill}
									contentFit="cover"
								/>
							) : null}
							{defaultFile !== undefined ? (
								<View style={detailsStyles.playBadge}>
									<Play size={iconSize.xs} color={overlay.white} />
								</View>
							) : null}
						</View>
						<View style={detailsStyles.episodeBody}>
							<AppText variant="body" numberOfLines={1}>
								{episodeLabel}
							</AppText>
							{episode.overview !== null ? (
								<AppText variant="caption" numberOfLines={2} color={colors.textMuted}>
									{episode.overview}
								</AppText>
							) : null}
							{progressInfo !== null && progressInfo.percent > 0 ? (
								<View style={[detailsStyles.episodeProgress, { backgroundColor: colors.border }]}>
									<View
										style={{
											width: `${progressInfo.percent}%`,
											height: layout.progressHeight,
											backgroundColor: colors.accent,
										}}
									/>
								</View>
							) : null}
						</View>
					</AppPressable>
				);
			})}
		</View>
	);
}
