import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Info from "lucide-react-native/icons/info";
import Play from "lucide-react-native/icons/play";
import Shuffle from "lucide-react-native/icons/shuffle";
import Star from "lucide-react-native/icons/star";
import { StyleSheet, View } from "react-native";
import { currentMessageLocale, t } from "@/common/i18n/messages";
import { withAlpha } from "@/common/lib/color";
import { formatDecimalForLocale } from "@/common/lib/format";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvScrollHint } from "@/platforms/tv/ui/tv-scroll-hint";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";
import { useHomeHero } from "./tv-home-hero-store";
import type { HomeHeroItem } from "./tv-home-model";

const COPY_MAX_WIDTH = 580;
const COPY_BOTTOM = tvMetrics.safeBottom + 40;
const STAR_SIZE = 18;
const BOTTOM_SCRIM_START = 0.45;

interface TvHomeBackdropProps {
	seed: HomeHeroItem | undefined;
}

export function TvHomeBackdrop({ seed }: TvHomeBackdropProps) {
	const item = useHomeHero(seed);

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
				colors={[withAlpha(tvColors.background, 0.95), withAlpha(tvColors.background, 0.55), "transparent"]}
				locations={[0, 0.5, 1]}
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
	height: number;
	onPlay: () => void;
	onDetails: () => void;
	onRandomPick: () => void;
	randomBusy: boolean;
	onActionsFocus: () => void;
}

function TvHomeHero({ item, height, onPlay, onDetails, onRandomPick, randomBusy, onActionsFocus }: TvHomeHeroProps) {
	const overview = item?.overview;
	const metaLine = [item?.year, item?.typeLabel].filter((part): part is string => part !== undefined && part.length > 0).join(" • ");

	return (
		<View style={{ height, justifyContent: "flex-end", paddingLeft: tvMetrics.contentX, paddingBottom: COPY_BOTTOM }}>
			{item !== undefined && (
				<View style={{ width: COPY_MAX_WIDTH, gap: 10 }}>
					<TvText variant="label" color={tvColors.accent}>
						{item.eyebrow}
					</TvText>
					<TvText variant="hero" numberOfLines={2}>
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
						<TvText variant="body" numberOfLines={2}>
							{overview}
						</TvText>
					)}
					<View style={{ flexDirection: "row", gap: tvMetrics.gap, marginTop: 6 }}>
						<TvButton label={t().heroPlay()} icon={Play} primary onPress={onPlay} onFocus={onActionsFocus} />
						<TvButton label={t().detailsButton()} icon={Info} onPress={onDetails} onFocus={onActionsFocus} />
						<TvButton label={t().homeRandomPick()} icon={Shuffle} disabled={randomBusy} onPress={onRandomPick} onFocus={onActionsFocus} />
					</View>
				</View>
			)}
			<TvScrollHint />
		</View>
	);
}

interface TvHomeHeroHeaderProps {
	height: number;
	seed: HomeHeroItem | undefined;
	onPlay: (hero: HomeHeroItem) => void;
	onDetails: (hero: HomeHeroItem) => void;
	onRandomPick: () => void;
	randomBusy: boolean;
	onActionsFocus: () => void;
}

export function TvHomeHeroHeader({ height, seed, onPlay, onDetails, onRandomPick, randomBusy, onActionsFocus }: TvHomeHeroHeaderProps) {
	const item = useHomeHero(seed);

	return (
		<TvHomeHero
			item={item}
			height={height}
			onPlay={() => {
				if (item !== undefined) onPlay(item);
			}}
			onDetails={() => {
				if (item !== undefined) onDetails(item);
			}}
			onRandomPick={onRandomPick}
			randomBusy={randomBusy}
			onActionsFocus={onActionsFocus}
		/>
	);
}
