import { FlashList } from "@shopify/flash-list";
import { type ReactNode, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import type { MediaCardModel } from "@/common/features/browse/media-card-model";
import { layout } from "@/common/lib/theme";
import { Stack } from "@/common/ui/stack";
import { MediaCard } from "@/platforms/phone/ui/browse/media-card";
import { SectionTitle } from "@/platforms/phone/ui/section-title";

interface MediaRowProps {
	title: string;
	items: readonly MediaCardModel[] | undefined;
	onPressItem: (metadataId: string) => void;
}

const styles = StyleSheet.create({
	separator: {
		width: layout.cardGap,
	},
	content: {
		paddingHorizontal: layout.screenX,
	},
});

function CardGap(): ReactNode {
	return <View style={styles.separator} />;
}

export function MediaRow({ title, items, onPressItem }: MediaRowProps) {
	const cards = useMemo(() => items ?? [], [items]);
	if (cards.length === 0) return null;

	return (
		<Stack gap="md">
			<SectionTitle>{title}</SectionTitle>
			<FlashList
				horizontal
				data={cards}
				renderItem={({ item }) => <MediaCard item={item} onPress={() => onPressItem(item.id)} />}
				ItemSeparatorComponent={CardGap}
				contentContainerStyle={styles.content}
				showsHorizontalScrollIndicator={false}
				keyExtractor={(item) => item.id}
			/>
		</Stack>
	);
}
