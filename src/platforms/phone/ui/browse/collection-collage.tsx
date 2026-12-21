import type { CollectionWithRelations } from "@reelvault/sdk/common";
import { Image } from "expo-image";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { resolveImageUrl } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
import { Row } from "@/platforms/phone/ui/row";
import { Stack } from "@/platforms/phone/ui/stack";
import { radius } from "@/platforms/phone/ui/tokens";

type PosterImage = CollectionWithRelations["posterImages"][number];

const SLOTS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
const MAX_TILES = SLOTS.length;

const styles = StyleSheet.create({
	frame: {
		aspectRatio: 2 / 3,
		borderRadius: radius.md,
		overflow: "hidden",
	},
	fill: {
		flex: 1,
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
					transition={{ duration: 150, skipOnCacheHit: "all" }}
					recyclingKey={poster.imageId}
					cachePolicy="memory-disk"
				/>
			) : null}
		</View>
	);
}

function arrange(tiles: ReactNode[]): ReactNode {
	if (tiles.length <= 2)
		return (
			<Row gap="hairline" style={styles.fill}>
				{tiles}
			</Row>
		);
	if (tiles.length === 3) {
		return (
			<Row gap="hairline" style={styles.fill}>
				{tiles[0]}
				<Stack gap="hairline" style={styles.fill}>
					{tiles[1]}
					{tiles[2]}
				</Stack>
			</Row>
		);
	}
	return (
		<>
			<Row gap="hairline" style={styles.fill}>
				{tiles[0]}
				{tiles[1]}
			</Row>
			<Row gap="hairline" style={styles.fill}>
				{tiles[2]}
				{tiles[3]}
			</Row>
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
	return (
		<Stack gap="hairline" style={[styles.frame, { backgroundColor: colors.surfaceElevated }]}>
			{arrange(tiles)}
		</Stack>
	);
}
