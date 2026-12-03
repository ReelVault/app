import type { CollectionWithRelations } from "@reelvault/sdk/common";
import { Image } from "expo-image";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { resolveImageUrl } from "@/lib/media-images";
import { radius } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

type PosterImage = CollectionWithRelations["posterImages"][number];

const SLOTS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
const MAX_TILES = SLOTS.length;
const TILE_GAP = 2;

const styles = StyleSheet.create({
	frame: {
		aspectRatio: 2 / 3,
		gap: TILE_GAP,
		borderRadius: radius.md,
		overflow: "hidden",
	},
	row: {
		flex: 1,
		flexDirection: "row",
		gap: TILE_GAP,
	},
	column: {
		flex: 1,
		gap: TILE_GAP,
	},
	tile: {
		flex: 1,
	},
});

function Tile({
	poster,
	serverUrl,
	backgroundColor,
}: {
	poster: PosterImage | undefined;
	serverUrl: string | undefined;
	backgroundColor: string;
}) {
	return (
		<View style={[styles.tile, { backgroundColor }]}>
			{poster !== undefined ? (
				<Image
					source={{ uri: resolveImageUrl(serverUrl, poster.imageId, { width: 300, height: 450, cacheKey: poster.updatedAt }) }}
					style={StyleSheet.absoluteFill}
					contentFit="cover"
					transition={150}
				/>
			) : null}
		</View>
	);
}

function arrange(tiles: ReactNode[]): ReactNode {
	if (tiles.length <= 2) return <View style={styles.row}>{tiles}</View>;
	if (tiles.length === 3) {
		return (
			<View style={styles.row}>
				{tiles[0]}
				<View style={styles.column}>
					{tiles[1]}
					{tiles[2]}
				</View>
			</View>
		);
	}
	return (
		<>
			<View style={styles.row}>
				{tiles[0]}
				{tiles[1]}
			</View>
			<View style={styles.row}>
				{tiles[2]}
				{tiles[3]}
			</View>
		</>
	);
}

interface CollectionCollageProps {
	images: readonly PosterImage[];
	serverUrl: string | undefined;
}

export function CollectionCollage({ images, serverUrl }: CollectionCollageProps) {
	const { colors } = useTheme();
	const count = Math.max(Math.min(images.length, MAX_TILES), 1);
	const tiles = SLOTS.slice(0, count).map((slot, index) => (
		<Tile key={slot} poster={images[index]} serverUrl={serverUrl} backgroundColor={colors.surface} />
	));
	return <View style={[styles.frame, { backgroundColor: colors.surfaceElevated }]}>{arrange(tiles)}</View>;
}
