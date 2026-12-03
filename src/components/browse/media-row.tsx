import { FlashList } from "@shopify/flash-list";
import { type ReactNode, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { MediaCard, type MediaCardModel } from "@/components/browse/media-card";
import { SectionTitle } from "@/components/ui/section-title";
import { layout, spacing } from "@/lib/theme";

interface MediaRowProps {
	title: string;
	items: readonly MediaCardModel[] | undefined;
	onPressItem: (metadataId: string) => void;
}

const styles = StyleSheet.create({
	container: {
		gap: spacing.md,
	},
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
		<View style={styles.container}>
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
		</View>
	);
}
