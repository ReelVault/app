import { Image } from "expo-image";
import { memo, type ReactNode } from "react";
import { FlatList, View } from "react-native";

import {
	type DetailsSeasons,
	type DetailsUserProgress,
	episodeProgress,
	preferredPlayableFile,
	runtimeMinutesFromSeconds,
} from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { formatMinutes } from "@/common/lib/duration";
import { resolveImageUrl } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvText } from "@/platforms/tv/ui/tv-text";

type SeasonEntry = DetailsSeasons[number];
type EpisodeEntry = SeasonEntry["episodes"][number];

const EPISODE_WIDTH = tvSize(280);
const EPISODE_HEIGHT = tvSize(158);
const SEASON_CHIP_HEIGHT = tvSize(36);

function chipBackground(focused: boolean, active: boolean): string {
	if (focused) return tvColors.focusFill;
	return active ? tvColors.accent : "rgba(255,255,255,0.12)";
}

function chipForeground(focused: boolean, active: boolean): string {
	if (focused) return tvColors.focusText;
	return active ? tvColors.onAccent : tvColors.textPrimary;
}

function TvSeasonChip({
	label,
	active,
	onPress,
	onFocus,
}: {
	label: string;
	active: boolean;
	onPress: () => void;
	onFocus: () => void;
}): ReactNode {
	return (
		<TvFocusable ring={false} scale={1.05} borderRadius={999} onPress={onPress} onFocus={onFocus} accessibilityLabel={label}>
			{({ focused }) => (
				<View
					style={{
						height: SEASON_CHIP_HEIGHT,
						justifyContent: "center",
						paddingHorizontal: 18,
						borderRadius: 999,
						backgroundColor: chipBackground(focused, active),
					}}
				>
					<TvText variant="label" color={chipForeground(focused, active)}>
						{label}
					</TvText>
				</View>
			)}
		</TvFocusable>
	);
}

const TvEpisodeCard = memo(function TvEpisodeCard({
	episode,
	serverUrl,
	progressPercent,
	onOpen,
	onFocus,
}: {
	episode: EpisodeEntry;
	serverUrl: string | undefined;
	progressPercent: number;
	onOpen: (mediaFileId: string) => void;
	onFocus: () => void;
}): ReactNode {
	const preferredFile = preferredPlayableFile(episode.mediaFiles, episode.preferredMediaFileId);
	const runtimeMinutes = runtimeMinutesFromSeconds(preferredFile?.duration ?? null);
	const runtimeLabel = runtimeMinutes === null ? "" : formatMinutes(runtimeMinutes);
	const label = t().detailsEpisodeLabel(episode.episodeNumber, episode.title);
	const imageUrl = episode.imageId !== null ? resolveImageUrl(serverUrl, episode.imageId, { width: 560 }) : undefined;
	return (
		<View style={{ width: EPISODE_WIDTH, gap: 8 }}>
			<TvFocusable
				borderRadius={tvMetrics.radius}
				scale={1.05}
				disabled={preferredFile === undefined}
				accessibilityLabel={label}
				onFocus={onFocus}
				onPress={() => {
					if (preferredFile !== undefined) onOpen(preferredFile.id);
				}}
			>
				<View
					style={{
						width: EPISODE_WIDTH,
						height: EPISODE_HEIGHT,
						borderRadius: tvMetrics.radius,
						overflow: "hidden",
						backgroundColor: tvColors.surfaceElevated,
					}}
				>
					{imageUrl !== undefined ? (
						<Image
							source={{ uri: imageUrl }}
							style={{ width: EPISODE_WIDTH, height: EPISODE_HEIGHT }}
							contentFit="cover"
							transition={{ duration: 150, skipOnCacheHit: "all" }}
							recyclingKey={episode.id}
							cachePolicy="memory-disk"
							allowDownscaling
							priority="low"
						/>
					) : null}
					{progressPercent > 0 ? (
						<View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 4, backgroundColor: "rgba(255,255,255,0.25)" }}>
							<View style={{ width: `${Math.min(100, progressPercent)}%`, height: 4, backgroundColor: tvColors.accent }} />
						</View>
					) : null}
				</View>
			</TvFocusable>
			<TvText variant="label" numberOfLines={1}>
				{label}
			</TvText>
			{runtimeLabel !== "" ? (
				<TvText variant="caption" numberOfLines={1}>
					{runtimeLabel}
				</TvText>
			) : null}
		</View>
	);
});

export const TvEpisodesShelf = memo(function TvEpisodesShelf({
	seasons,
	loading,
	loadFailed,
	onRetry,
	selectedSeasonIndex,
	onSelectSeason,
	progress,
	serverUrl,
	onOpenEpisode,
	onFocusSection,
}: {
	seasons: DetailsSeasons;
	loading: boolean;
	loadFailed: boolean;
	onRetry: () => void;
	selectedSeasonIndex: number;
	onSelectSeason: (index: number) => void;
	progress: DetailsUserProgress | undefined;
	serverUrl: string | undefined;
	onOpenEpisode: (mediaFileId: string) => void;
	onFocusSection: () => void;
}): ReactNode {
	if (loadFailed && seasons.length === 0) {
		return (
			<View style={{ gap: tvMetrics.gap, paddingLeft: tvMetrics.contentX }}>
				<TvText variant="heading">{t().detailsEpisodes()}</TvText>
				<TvText variant="body">{t().errorGeneric()}</TvText>
				<View>
					<TvButton label={t().retryButton()} primary onPress={onRetry} />
				</View>
			</View>
		);
	}
	if (loading && seasons.length === 0) {
		return (
			<View style={{ gap: tvMetrics.gap, paddingLeft: tvMetrics.contentX }}>
				<TvText variant="heading">{t().detailsEpisodes()}</TvText>
				<TvText variant="body">{t().loadingGeneric()}</TvText>
			</View>
		);
	}
	if (seasons.length === 0) return null;
	const selectedSeason = seasons.at(selectedSeasonIndex) ?? seasons[0];
	const selectedSeasonLoading = loading && selectedSeason.episodes.length === 0;
	return (
		<View style={{ gap: tvMetrics.gap }}>
			<TvText variant="heading" style={{ paddingLeft: tvMetrics.contentX }}>
				{t().detailsEpisodes()}
			</TvText>
			{staleErrorVisible({ queryFailed: loadFailed, hasData: seasons.length > 0 }) ? (
				<View style={{ gap: tvMetrics.gap, paddingLeft: tvMetrics.contentX, alignItems: "flex-start" }}>
					<TvText variant="caption" color={tvColors.danger}>
						{t().errorGeneric()}
					</TvText>
					<TvButton label={t().retryButton()} onPress={onRetry} />
				</View>
			) : null}
			{seasons.length > 1 ? (
				<FlatList
					removeClippedSubviews={false}
					fadingEdgeLength={tvMetrics.safeX}
					horizontal
					showsHorizontalScrollIndicator={false}
					data={seasons}
					keyExtractor={(season) => season.id}
					initialNumToRender={8}
					maxToRenderPerBatch={4}
					windowSize={3}
					updateCellsBatchingPeriod={50}
					contentContainerStyle={{ paddingLeft: tvMetrics.contentX, paddingRight: tvMetrics.safeX, paddingVertical: 4, gap: 10 }}
					renderItem={({ item, index }) => (
						<TvSeasonChip
							label={t().detailsSeasonNumber(item.seasonNumber)}
							active={index === selectedSeasonIndex}
							onPress={() => onSelectSeason(index)}
							onFocus={onFocusSection}
						/>
					)}
				/>
			) : null}
			{selectedSeasonLoading ? (
				<TvText variant="body" style={{ paddingLeft: tvMetrics.contentX }}>
					{t().loadingGeneric()}
				</TvText>
			) : (
				<FlatList
					removeClippedSubviews={false}
					fadingEdgeLength={tvMetrics.safeX}
					horizontal
					showsHorizontalScrollIndicator={false}
					data={selectedSeason.episodes}
					keyExtractor={(episode) => episode.id}
					initialNumToRender={5}
					maxToRenderPerBatch={3}
					windowSize={3}
					updateCellsBatchingPeriod={50}
					getItemLayout={(_data, index) => ({ length: EPISODE_WIDTH, offset: tvMetrics.contentX + index * (EPISODE_WIDTH + 16), index })}
					contentContainerStyle={{ paddingLeft: tvMetrics.contentX, paddingRight: tvMetrics.safeX, paddingVertical: 8, gap: 16 }}
					renderItem={({ item: episode }) => (
						<TvEpisodeCard
							episode={episode}
							serverUrl={serverUrl}
							progressPercent={progress === undefined ? 0 : (episodeProgress(episode.id, progress)?.percent ?? 0)}
							onOpen={onOpenEpisode}
							onFocus={onFocusSection}
						/>
					)}
				/>
			)}
		</View>
	);
});
