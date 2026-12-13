import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { TvScrollHint } from "@/platforms/tv/ui/tv-scroll-hint";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

export interface TvDetailsHeroProps {
	height: number;
	backdropUrl: string | undefined;
	title: string;
	metaParts: readonly string[];
	overview: string;
	children: ReactNode;
	onFocusActions: () => void;
}

export function TvDetailsHero({
	height,
	backdropUrl,
	title,
	metaParts,
	overview,
	children,
	onFocusActions,
}: TvDetailsHeroProps): ReactNode {
	return (
		<View style={{ height, width: "100%", overflow: "hidden", backgroundColor: tvColors.background }}>
			{backdropUrl !== undefined ? (
				<Image
					source={{ uri: backdropUrl }}
					style={StyleSheet.absoluteFill}
					contentFit="cover"
					transition={{ duration: 200, skipOnCacheHit: "all" }}
					cachePolicy="memory-disk"
					priority="high"
					allowDownscaling
				/>
			) : null}
			<LinearGradient
				colors={["rgba(6,6,6,0.95)", "rgba(6,6,6,0.6)", "rgba(6,6,6,0)"]}
				locations={[0, 0.5, 1]}
				start={{ x: 0, y: 0.5 }}
				end={{ x: 1, y: 0.5 }}
				style={StyleSheet.absoluteFill}
			/>
			<LinearGradient
				colors={["rgba(6,6,6,0)", "rgba(6,6,6,0.4)", tvColors.background]}
				locations={[0.4, 0.75, 1]}
				style={StyleSheet.absoluteFill}
			/>
			<View
				onFocus={onFocusActions}
				style={{ position: "absolute", bottom: tvMetrics.safeBottom + 40, left: tvMetrics.contentX, width: "62%", gap: 12 }}
			>
				<TvText variant="hero" numberOfLines={2}>
					{title}
				</TvText>
				<View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
					{metaParts.map((part) => (
						<TvText key={part} variant="label" color={tvColors.textSecondary}>
							{part}
						</TvText>
					))}
				</View>
				<TvText variant="body" numberOfLines={3}>
					{overview}
				</TvText>
				{children}
			</View>
			<TvScrollHint />
		</View>
	);
}
