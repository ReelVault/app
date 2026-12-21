import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";

import { useCollectionItems, type useSimilar } from "@/common/features/browse/hooks";
import type { DetailsMetadata } from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { toCardItem } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { MediaRow } from "@/platforms/phone/ui/browse/media-row";
import { detailsStyles } from "@/platforms/phone/ui/details/details-styles";
import { SkeletonRail } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";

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
	if (items.isLoading) return <SkeletonRail />;
	if (items.isError && items.data === undefined) {
		return (
			<Stack gap="sm">
				<AppText variant="heading">{title}</AppText>
				<AppText variant="body">{t().errorGeneric()}</AppText>
				<AppButton label={t().retryButton()} variant="tonal" onPress={() => detach(items.refetch())} />
			</Stack>
		);
	}
	return (
		<Stack gap="sm">
			{staleErrorVisible({ queryFailed: items.isError, hasData: cards.length > 0 }) ? (
				<Stack gap="sm">
					<AppText variant="caption">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(items.refetch())} />
				</Stack>
			) : null}
			<MediaRow title={title} items={cards} onPressItem={(nextId) => router.push(`/details/${nextId}`)} />
		</Stack>
	);
}

export function DetailsRails({
	metadata,
	similar,
	similarLoadFailed,
	onRetrySimilar,
	serverUrl,
	metadataId,
	onOpenDetails,
}: {
	metadata: DetailsMetadata;
	similar: ReturnType<typeof useSimilar>["data"];
	similarLoadFailed: boolean;
	onRetrySimilar: () => void;
	serverUrl: string | undefined;
	metadataId: string;
	onOpenDetails: (id: string) => void;
}): ReactNode {
	let similarRow: ReactNode = null;
	if (similar === undefined && similarLoadFailed) {
		similarRow = (
			<Stack gap="sm">
				<AppText variant="heading">{t().detailsSimilar()}</AppText>
				<AppText variant="body">{t().errorGeneric()}</AppText>
				<AppButton label={t().retryButton()} variant="tonal" onPress={onRetrySimilar} />
			</Stack>
		);
	} else if (similar !== undefined && similar.data.length > 0) {
		similarRow = (
			<Stack gap="sm">
				{staleErrorVisible({ queryFailed: similarLoadFailed, hasData: true }) ? (
					<Stack gap="sm">
						<AppText variant="caption">{t().errorGeneric()}</AppText>
						<AppButton label={t().retryButton()} variant="ghost" onPress={onRetrySimilar} />
					</Stack>
				) : null}
				<MediaRow
					title={t().detailsSimilar()}
					items={similar.data.map((item) => toCardItem(serverUrl, item))}
					onPressItem={onOpenDetails}
				/>
			</Stack>
		);
	}
	return (
		<View style={detailsStyles.railStack}>
			{metadata.collection !== null && metadata.collection !== undefined ? (
				<DetailsCollectionRow
					collectionId={metadata.collection.id}
					title={metadata.collection.name}
					serverUrl={serverUrl}
					metadataId={metadataId}
				/>
			) : null}
			{similarRow}
		</View>
	);
}
