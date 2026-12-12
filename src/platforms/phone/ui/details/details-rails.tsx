import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useCollectionItems, type useSimilar } from "@/common/features/browse/hooks";
import type { DetailsMetadata } from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { toCardItem } from "@/common/lib/media-images";
import { MediaRow } from "@/platforms/phone/ui/browse/media-row";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";

function DetailsCollectionRow({
	collectionId,
	title,
	serverUrl,
	metadataId,
}: {
	collectionId: string;
	title: string;
	serverUrl: string | undefined;
	metadataId: string;
}): ReactNode {
	const router = useRouter();
	const items = useCollectionItems(collectionId, "release_date");
	const cards = (items.data?.pages ?? []).flatMap((page) =>
		page.data.map((item) => ({ ...toCardItem(serverUrl, item), isCurrent: item.id === metadataId })),
	);
	return <MediaRow title={title} items={cards} onPressItem={(nextId) => router.push(`/details/${nextId}`)} />;
}

export function DetailsRails({
	metadata,
	similar,
	serverUrl,
	metadataId,
	onOpenDetails,
}: {
	metadata: DetailsMetadata;
	similar: ReturnType<typeof useSimilar>["data"];
	serverUrl: string | undefined;
	metadataId: string;
	onOpenDetails: (id: string) => void;
}): ReactNode {
	return (
		<View style={detailsStyles.railStack}>
			{metadata.collections.map((collection) => (
				<DetailsCollectionRow
					key={collection.id}
					collectionId={collection.id}
					title={collection.name}
					serverUrl={serverUrl}
					metadataId={metadataId}
				/>
			))}
			{similar !== undefined && similar.data.length > 0 ? (
				<MediaRow
					title={t().detailsSimilar()}
					items={similar.data.map((item) => toCardItem(serverUrl, item))}
					onPressItem={onOpenDetails}
				/>
			) : null}
		</View>
	);
}
