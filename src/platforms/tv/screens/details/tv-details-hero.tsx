import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvScrollHint } from "@/platforms/tv/ui/tv-scroll-hint";
import { TvText } from "@/platforms/tv/ui/tv-text";

const COPY_MAX_WIDTH = tvSize(580);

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
			<View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(6,6,6,0.3)" }]} />
			<LinearGradient
				colors={["rgba(6,6,6,0.97)", "rgba(6,6,6,0.82)", "rgba(6,6,6,0.15)"]}
				locations={[0, 0.55, 1]}
				start={{ x: 0, y: 0.5 }}
				end={{ x: 1, y: 0.5 }}
				style={StyleSheet.absoluteFill}
			/>
			<LinearGradient
				colors={["rgba(6,6,6,0)", "rgba(6,6,6,0.7)", tvColors.background]}
				locations={[0.45, 0.8, 1]}
				style={StyleSheet.absoluteFill}
			/>
			<View
				onFocus={onFocusActions}
				style={{ flex: 1, justifyContent: "center", paddingLeft: tvMetrics.contentX, paddingBottom: tvMetrics.safeBottom, gap: 28 }}
			>
				<View style={{ width: COPY_MAX_WIDTH, gap: 14 }}>
					<TvText variant="hero" accessibilityRole="header" numberOfLines={2}>
						{title}
					</TvText>
					<TvText variant="label" color={tvColors.textSecondary}>
						{metaParts.join("  •  ")}
					</TvText>
					<TvText variant="body" numberOfLines={3} style={{ lineHeight: tvSize(22) }}>
						{overview}
					</TvText>
				</View>
				{children}
			</View>
			<TvScrollHint />
		</View>
	);
}
