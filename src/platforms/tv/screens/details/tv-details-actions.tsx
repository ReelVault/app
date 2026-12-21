import type { MetadataState } from "@reelvault/sdk/common";
import type { LucideIcon } from "lucide-react-native";
import Check from "lucide-react-native/icons/check";
import Heart from "lucide-react-native/icons/heart";
import ListPlus from "lucide-react-native/icons/list-plus";
import Play from "lucide-react-native/icons/play";
import Plus from "lucide-react-native/icons/plus";
import ThumbsDown from "lucide-react-native/icons/thumbs-down";
import ThumbsUp from "lucide-react-native/icons/thumbs-up";
import type { ReactNode } from "react";
import { useState } from "react";
import { View } from "react-native";

import type { PlaybackLoadFailure } from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { TvAddToPlaylist } from "@/platforms/tv/screens/details/tv-add-to-playlist";
import { nextOpenPanel, type TvDetailsPanel } from "@/platforms/tv/screens/details/tv-details-panels";
import { TvWatchedButton } from "@/platforms/tv/screens/details/tv-details-watched";
import { tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvActionPill } from "@/platforms/tv/ui/tv-action-pill";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvDialog } from "@/platforms/tv/ui/tv-dialog";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvText } from "@/platforms/tv/ui/tv-text";

function rateIconFor(rating: number | null): LucideIcon {
	if (rating === 0) return ThumbsDown;
	if (rating === 2) return Heart;
	return ThumbsUp;
}

export interface TvDetailsActionsProps {
	metadataId: string;
	watchableFileIds: string[];
	wholeSeries: boolean;
	watchStatus: MetadataState["status"] | undefined;
	resumeAvailable: boolean;
	playDisabled: boolean;
	playBlockedReason?: string | undefined;
	playbackFailure?: PlaybackLoadFailure | null;
	onRetryPlay?: () => void;
	progressPercent: number;
	onPlay: () => void;
	inWatchlist: boolean;
	watchlistPending: boolean;
	onToggleWatchlist: () => void;
	rating: number | null;
	ratingPending: boolean;
	onPickRating: (value: number) => void;
}

export function TvDetailsActions({
	metadataId,
	watchableFileIds,
	wholeSeries,
	watchStatus,
	resumeAvailable,
	playDisabled,
	playBlockedReason,
	playbackFailure = null,
	onRetryPlay,
	progressPercent,
	onPlay,
	inWatchlist,
	watchlistPending,
	onToggleWatchlist,
	rating,
	ratingPending,
	onPickRating,
}: TvDetailsActionsProps): ReactNode {
	const [openPanel, setOpenPanel] = useState<TvDetailsPanel | null>(null);
	const ratingChoices = [
		{ value: 0, icon: ThumbsDown, label: t().ratingDislike() },
		{ value: 1, icon: ThumbsUp, label: t().ratingLike() },
		{ value: 2, icon: Heart, label: t().ratingLove() },
	];
	const rateIcon = rateIconFor(rating);
	return (
		<View style={{ gap: tvMetrics.gap }}>
			<View style={{ flexDirection: "row", alignItems: "center", gap: tvMetrics.gap }}>
				<TvAutoFocus initial={!playDisabled}>
					<TvActionPill
						primary
						label={resumeAvailable ? t().heroResume() : t().detailsPlay()}
						icon={Play}
						disabled={playDisabled}
						progressPercent={progressPercent}
						onPress={onPlay}
					/>
				</TvAutoFocus>
				<TvActionPill
					compact
					label={inWatchlist ? t().detailsInWatchlist() : t().detailsAddToWatchlist()}
					icon={inWatchlist ? Check : Plus}
					active={inWatchlist}
					disabled={watchlistPending}
					onPress={onToggleWatchlist}
				/>
				<TvWatchedButton metadataId={metadataId} fileIds={watchableFileIds} watchStatus={watchStatus} wholeSeries={wholeSeries} />
				<TvActionPill
					compact
					label={t().detailsRateAction()}
					icon={rateIcon}
					active={rating !== null}
					onPress={() => setOpenPanel((current) => nextOpenPanel(current, "rating"))}
				/>
				<TvActionPill
					compact
					label={t().playlistAddTo()}
					icon={ListPlus}
					active={openPanel === "playlist"}
					onPress={() => setOpenPanel((current) => nextOpenPanel(current, "playlist"))}
				/>
			</View>
			{playBlockedReason !== undefined ? <TvText variant="caption">{playBlockedReason}</TvText> : null}
			{playbackFailure !== null && onRetryPlay !== undefined ? (
				<View style={{ gap: tvMetrics.gap, alignItems: "flex-start" }}>
					<TvText variant="caption">{playbackFailure === "blocked" ? t().detailsPlayLoadFailed() : t().errorGeneric()}</TvText>
					<TvButton label={t().retryButton()} onPress={onRetryPlay} />
				</View>
			) : null}
			{openPanel === "playlist" ? <TvAddToPlaylist metadataId={metadataId} onClose={() => setOpenPanel(null)} /> : null}
			{openPanel === "rating" ? (
				<TvDialog title={t().detailsRateAction()} width={tvSize(560)} onClose={() => setOpenPanel(null)}>
					<View style={{ flexDirection: "row", justifyContent: "center", gap: tvMetrics.gap, paddingVertical: 8 }}>
						{ratingChoices.map((choice) => (
							<TvAutoFocus key={choice.value} active={choice.value === (rating ?? 1)}>
								<TvActionPill
									label={choice.label}
									icon={choice.icon}
									active={rating === choice.value}
									disabled={ratingPending}
									onPress={() => {
										onPickRating(choice.value);
										setOpenPanel(null);
									}}
								/>
							</TvAutoFocus>
						))}
					</View>
					<View style={{ alignItems: "center" }}>
						<TvButton label={t().confirmCancel()} onPress={() => setOpenPanel(null)} />
					</View>
				</TvDialog>
			) : null}
		</View>
	);
}
