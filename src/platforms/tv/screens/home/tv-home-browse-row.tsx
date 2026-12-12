import { useRouter } from "expo-router";
import { View } from "react-native";
import { t } from "@/common/i18n/messages";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

const TILE_WIDTH = 240;
const TILE_HEIGHT = 92;

export function TvHomeBrowseRow() {
	const router = useRouter();
	const tiles = [
		{ key: "libraries", label: t().homeSubCategories(), href: "/libraries" },
		{ key: "collections", label: t().homeSubCollections(), href: "/collections" },
		{ key: "upcoming", label: t().homeSubUpcoming(), href: "/upcoming" },
	] as const;
	return (
		<View
			style={{
				flexDirection: "row",
				gap: tvMetrics.gap,
				paddingLeft: tvMetrics.contentX,
				paddingRight: tvMetrics.safeX,
				paddingVertical: 12,
			}}
		>
			{tiles.map((tile) => (
				<TvFocusable
					key={tile.key}
					accessibilityLabel={tile.label}
					onPress={() => router.push(tile.href)}
					style={{
						width: TILE_WIDTH,
						height: TILE_HEIGHT,
						justifyContent: "center",
						paddingHorizontal: 20,
						backgroundColor: tvColors.surfaceElevated,
					}}
				>
					<TvText variant="heading">{tile.label}</TvText>
				</TvFocusable>
			))}
		</View>
	);
}
