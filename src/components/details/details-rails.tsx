import type { MetadataDetailsViewResponse } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { MediaRow } from "@/components/browse/media-row";
import { detailsStyles } from "@/components/details/details-styles";
import { useCollectionItems, type useSimilar } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { toCardItem } from "@/lib/media-images";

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
	data,
	similar,
	serverUrl,
	metadataId,
	onOpenDetails,
}: {
	data: MetadataDetailsViewResponse;
	similar: ReturnType<typeof useSimilar>["data"];
	serverUrl: string | undefined;
	metadataId: string;
	onOpenDetails: (id: string) => void;
}): ReactNode {
	return (
		<View style={detailsStyles.railStack}>
			{data.metadata.collections.map((collection) => (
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
