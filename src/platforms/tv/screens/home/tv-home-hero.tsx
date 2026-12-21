import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Check from "lucide-react-native/icons/check";
import Info from "lucide-react-native/icons/info";
import Play from "lucide-react-native/icons/play";
import Plus from "lucide-react-native/icons/plus";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Star from "lucide-react-native/icons/star";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";

import { useMetadataStates, useToggleWatchlist } from "@/common/features/browse/hooks";
import { currentMessageLocale, t } from "@/common/i18n/messages";
import { withAlpha } from "@/common/lib/color";
import { detach } from "@/common/lib/detach";
import { formatDecimalForLocale } from "@/common/lib/format";
import { noop } from "@/common/lib/noop";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvActionPill } from "@/platforms/tv/ui/tv-action-pill";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvScrollHint } from "@/platforms/tv/ui/tv-scroll-hint";
import { TvText } from "@/platforms/tv/ui/tv-text";

import { useTvHomeHeroStore } from "./tv-home-hero-store";
import { type HeroWatchlistAction, heroWatchlistAction, type HomeHeroItem } from "./tv-home-model";

const COPY_MAX_WIDTH = tvSize(580);
const SLIDE_MS = 10_000;
const DOT_SIZE = tvSize(8);
const STAR_SIZE = tvSize(18);
const BOTTOM_SCRIM_START = 0.45;

function useSlide(slides: readonly HomeHeroItem[]): number {
	const slide = useTvHomeHeroStore((state) => state.slide);
	return slides.length === 0 ? 0 : slide % slides.length;
}

export function TvHomeBackdrop({ slides }: { slides: readonly HomeHeroItem[] }) {
	const item = slides.at(useSlide(slides));

	return (
		<View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: tvColors.background }]}>
			{item?.backdropUrl !== undefined && (
				<Image
					source={{ uri: item.backdropUrl }}
					style={StyleSheet.absoluteFill}
					contentFit="cover"
					transition={{ duration: 300, skipOnCacheHit: "all" }}
					recyclingKey={item.metadataId}
					cachePolicy="memory-disk"
					priority="high"
					allowDownscaling
				/>
			)}
			<LinearGradient
				colors={[withAlpha(tvColors.background, 0.97), withAlpha(tvColors.background, 0.8), withAlpha(tvColors.background, 0.1)]}
				locations={[0, 0.55, 1]}
				start={{ x: 0, y: 0.5 }}
				end={{ x: 1, y: 0.5 }}
				style={StyleSheet.absoluteFill}
			/>
			<LinearGradient
				colors={["transparent", tvColors.background]}
				locations={[BOTTOM_SCRIM_START, 1]}
				start={{ x: 0.5, y: 0 }}
				end={{ x: 0.5, y: 1 }}
				style={StyleSheet.absoluteFill}
			/>
		</View>
	);
}

interface TvHomeHeroProps {
	item: HomeHeroItem | undefined;
	slide: number;
	slideCount: number;
	height: number;
	onPlay: () => void;
	onDetails: () => void;
	inWatchlist: boolean;
	watchlistAction: HeroWatchlistAction;
	onToggleWatchlist: () => void;
	onRetryWatchlist: () => void;
	onActionsFocus: () => void;
}

function TvHomeHero({
	item,
	slide,
	slideCount,
	height,
	onPlay,
	onDetails,
	inWatchlist,
	watchlistAction,
	onToggleWatchlist,
	onRetryWatchlist,
	onActionsFocus,
}: TvHomeHeroProps) {
	const overview = item?.overview;
	const metaLine = [item?.year, item?.typeLabel].filter((part): part is string => part !== undefined && part.length > 0).join(" • ");
	let watchlistLabel = inWatchlist ? t().detailsInWatchlist() : t().detailsAddToWatchlist();
	let watchlistIcon = inWatchlist ? Check : Plus;
	if (watchlistAction === "retry") {
		watchlistLabel = t().retryButton();
		watchlistIcon = RefreshCw;
	}

	return (
		<View style={{ height, justifyContent: "center", paddingLeft: tvMetrics.contentX }}>
			{item !== undefined && (
				<View style={{ width: COPY_MAX_WIDTH, gap: 14 }}>
					<TvText variant="label" color={tvColors.accent}>
						{item.eyebrow}
					</TvText>
					<TvText variant="hero" accessibilityRole="header" numberOfLines={2}>
						{item.title}
					</TvText>
					<View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
						{item.rating !== undefined && (
							<View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
								<Star size={STAR_SIZE} color={tvColors.rating} fill={tvColors.rating} />
								<TvText variant="label" color={tvColors.textSecondary}>
									{formatDecimalForLocale(item.rating, currentMessageLocale())}
								</TvText>
							</View>
						)}
						{metaLine.length > 0 && (
							<TvText variant="label" color={tvColors.textSecondary}>
								{metaLine}
							</TvText>
						)}
					</View>
					{overview !== undefined && overview.length > 0 && (
						<TvText variant="body" numberOfLines={3} style={{ lineHeight: tvSize(22) }}>
							{overview}
						</TvText>
					)}
					<View style={{ flexDirection: "row", gap: tvMetrics.gap, marginTop: 14 }}>
						<TvAutoFocus initial>
							<TvActionPill label={t().heroPlay()} icon={Play} primary onPress={onPlay} onFocus={onActionsFocus} />
						</TvAutoFocus>
						<TvActionPill compact label={t().detailsButton()} icon={Info} onPress={onDetails} onFocus={onActionsFocus} />
						<TvActionPill
							compact
							label={watchlistLabel}
							icon={watchlistIcon}
							active={watchlistAction !== "retry" && inWatchlist}
							disabled={watchlistAction === "disabled"}
							onPress={watchlistAction === "retry" ? onRetryWatchlist : onToggleWatchlist}
							onFocus={onActionsFocus}
						/>
					</View>
					{slideCount > 1 ? (
						<View style={{ flexDirection: "row", gap: DOT_SIZE, marginTop: 8 }}>
							{Array.from({ length: slideCount }, (_, index) => index).map((index) => (
								<View
									key={index}
									style={{
										width: index === slide ? DOT_SIZE * 3 : DOT_SIZE,
										height: DOT_SIZE,
										borderRadius: DOT_SIZE,
										backgroundColor: index === slide ? tvColors.accent : "rgba(255,255,255,0.3)",
									}}
								/>
							))}
						</View>
					) : null}
				</View>
			)}
			<TvScrollHint />
		</View>
	);
}

interface TvHomeHeroHeaderProps {
	height: number;
	slides: readonly HomeHeroItem[];
	onPlay: (hero: HomeHeroItem) => void;
	onDetails: (hero: HomeHeroItem) => void;
	onActionsFocus: () => void;
}

export function TvHomeHeroHeader({ height, slides, onPlay, onDetails, onActionsFocus }: TvHomeHeroHeaderProps) {
	const slide = useSlide(slides);
	const item = slides.at(slide);
	const rotating = useTvHomeHeroStore((state) => state.rotating) && slides.length > 1;
	const nextSlide = useTvHomeHeroStore((state) => state.nextSlide);
	const statesQuery = useMetadataStates(slides.map((hero) => hero.metadataId));
	const state = statesQuery.data?.data.find((row) => row.id === item?.metadataId)?.state;
	const toggleWatchlist = useToggleWatchlist(item?.metadataId ?? "");
	const inWatchlist = state?.inDefaultList ?? false;
	const watchlistAction = heroWatchlistAction({
		queryFailed: statesQuery.isError,
		hasState: state !== undefined,
		togglePending: toggleWatchlist.isPending,
	});

	useEffect(() => {
		if (!rotating) return noop;
		const timer = setInterval(nextSlide, SLIDE_MS);
		return () => clearInterval(timer);
	}, [rotating, nextSlide]);

	return (
		<TvHomeHero
			item={item}
			slide={slide}
			slideCount={slides.length}
			height={height}
			onPlay={() => {
				if (item !== undefined) onPlay(item);
			}}
			onDetails={() => {
				if (item !== undefined) onDetails(item);
			}}
			inWatchlist={inWatchlist}
			watchlistAction={watchlistAction}
			onToggleWatchlist={() => toggleWatchlist.mutate(inWatchlist)}
			onRetryWatchlist={() => detach(statesQuery.refetch())}
			onActionsFocus={onActionsFocus}
		/>
	);
}
