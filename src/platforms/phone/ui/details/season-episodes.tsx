import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import Play from "lucide-react-native/icons/play";
import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";

import {
	type DetailsSeasons,
	type DetailsUserProgress,
	episodeProgress,
	episodeWindow,
	preferredPlayableFile,
} from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { resolveImageUrl } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { overlay } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { iconSize, layout } from "@/platforms/phone/ui/tokens";

const INITIAL_EPISODE_COUNT = 15;
const EPISODE_PAGE_SIZE = 25;

export function SeasonEpisodes({
	metadataType,
	progress,
	seasons,
	loading,
	loadFailed,
	onRetry,
	selectedSeasonIndex,
	onSelectSeason,
	serverUrl,
	onOpenEpisode,
}: {
	metadataType: string;
	progress: DetailsUserProgress | undefined;
	seasons: DetailsSeasons;
	loading: boolean;
	loadFailed: boolean;
	onRetry: () => void;
	selectedSeasonIndex: number;
	onSelectSeason: (index: number) => void;
	serverUrl: string | undefined;
	onOpenEpisode: (mediaFileId: string) => void;
}): ReactNode {
	const { colors } = useTheme();
	const [visibleCount, setVisibleCount] = useState(INITIAL_EPISODE_COUNT);
	const [previousSelectedSeasonIndex, setPreviousSelectedSeasonIndex] = useState(selectedSeasonIndex);
	if (previousSelectedSeasonIndex !== selectedSeasonIndex) {
		setPreviousSelectedSeasonIndex(selectedSeasonIndex);
		setVisibleCount(INITIAL_EPISODE_COUNT);
	}
	if (metadataType !== "tv_show") return null;
	if (loading && seasons.length === 0) return <SkeletonGrid rows={2} />;
	if (loadFailed && seasons.length === 0) {
		return (
			<View style={detailsStyles.season}>
				<AppText variant="heading">{t().detailsEpisodes()}</AppText>
				<AppText variant="body" color={colors.textMuted}>
					{t().errorGeneric()}
				</AppText>
				<AppButton label={t().retryButton()} variant="tonal" onPress={onRetry} />
			</View>
		);
	}
	if (seasons.length === 0) return null;
	const selectedSeason = seasons.at(selectedSeasonIndex) ?? seasons[0];
	const selectedSeasonLoading = loading && selectedSeason.episodes.length === 0;
	const visibleEpisodes = episodeWindow(selectedSeason.episodes, visibleCount);
	const seasonChipActive = { backgroundColor: colors.accent, borderColor: colors.accent };
	const seasonChipTextActive = { color: colors.onAccent };
	return (
		<View style={detailsStyles.season}>
			<AppText variant="heading">{t().detailsEpisodes()}</AppText>
			{staleErrorVisible({ queryFailed: loadFailed, hasData: seasons.length > 0 }) ? (
				<View style={detailsStyles.season}>
					<AppText variant="caption">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={onRetry} />
				</View>
			) : null}
			{seasons.length > 1 ? (
				<FlashList
					horizontal
					showsHorizontalScrollIndicator={false}
					style={detailsStyles.seasonChips}
					data={seasons}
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
			{selectedSeasonLoading ? <SkeletonGrid rows={1} /> : null}
			{!selectedSeasonLoading &&
				visibleEpisodes.map((episode) => {
					const preferredFile = preferredPlayableFile(episode.mediaFiles, episode.preferredMediaFileId);
					const progressInfo = progress === undefined ? null : episodeProgress(episode.id, progress);
					const episodeLabel = `${episode.episodeNumber}. ${episode.title ?? t().detailsEpisodeLabel(episode.episodeNumber, null)}`;
					return (
						<AppPressable
							key={episode.id}
							style={detailsStyles.episode}
							disabled={preferredFile === undefined}
							onPress={() => {
								if (preferredFile !== undefined) onOpenEpisode(preferredFile.id);
							}}
						>
							<View style={[detailsStyles.episodeThumb, { backgroundColor: colors.surfaceElevated }]}>
								{episode.imageId !== null ? (
									<Image
										source={{ uri: resolveImageUrl(serverUrl, episode.imageId, { width: 300 }) }}
										style={StyleSheet.absoluteFill}
										contentFit="cover"
										cachePolicy="memory-disk"
									/>
								) : null}
								{preferredFile !== undefined ? (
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
			{visibleCount < selectedSeason.episodes.length ? (
				<AppButton label={t().searchLoadMore()} variant="ghost" onPress={() => setVisibleCount((count) => count + EPISODE_PAGE_SIZE)} />
			) : null}
		</View>
	);
}
