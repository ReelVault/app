import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Star from "lucide-react-native/icons/star";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

export interface TvDetailsHeroProps {
	height: number;
	backdropUrl: string | undefined;
	title: string;
	rating: string | undefined;
	metaParts: readonly string[];
	overview: string;
	children: ReactNode;
}

export function TvDetailsHero({ height, backdropUrl, title, rating, metaParts, overview, children }: TvDetailsHeroProps): ReactNode {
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
			<View style={{ position: "absolute", top: 60, left: tvMetrics.contentX, width: "62%", gap: 12 }}>
				<TvText variant="hero" numberOfLines={2}>
					{title}
				</TvText>
				<View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
					{rating !== undefined ? (
						<View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
							<Star size={16} color={tvColors.warning} fill={tvColors.warning} />
							<TvText variant="label">{rating}</TvText>
						</View>
					) : null}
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
		</View>
	);
}
