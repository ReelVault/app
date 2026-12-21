import { Image } from "expo-image";
import { memo, type ReactNode } from "react";
import { FlatList, View } from "react-native";

import type { castMembers } from "@/common/features/details/details-logic";
import { t } from "@/common/i18n/messages";
import { initialsOf } from "@/common/lib/initials";
import { resolveImageUrl } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvText } from "@/platforms/tv/ui/tv-text";

type CastEntry = ReturnType<typeof castMembers>[number];

const CAST_SIZE = tvSize(120);
const CAST_WIDTH = tvSize(140);

const TvCastCard = memo(function TvCastCard({
	entry,
	serverUrl,
	onOpen,
	onFocus,
}: {
	entry: CastEntry;
	serverUrl: string | undefined;
	onOpen: (personId: string) => void;
	onFocus: () => void;
}): ReactNode {
	const { person, character } = entry;
	const imageUrl = person.imageId !== null ? resolveImageUrl(serverUrl, person.imageId, { width: 240 }) : undefined;
	return (
		<View style={{ width: CAST_WIDTH, alignItems: "center", gap: 8 }}>
			<TvFocusable
				borderRadius={CAST_SIZE}
				scale={1.08}
				accessibilityLabel={person.name}
				onFocus={onFocus}
				onPress={() => onOpen(person.id)}
			>
				<View
					style={{
						width: CAST_SIZE,
						height: CAST_SIZE,
						borderRadius: CAST_SIZE / 2,
						overflow: "hidden",
						alignItems: "center",
						justifyContent: "center",
						backgroundColor: tvColors.surfaceElevated,
					}}
				>
					{imageUrl !== undefined ? (
						<Image
							source={{ uri: imageUrl }}
							style={{ width: CAST_SIZE, height: CAST_SIZE }}
							contentFit="cover"
							transition={{ duration: 150, skipOnCacheHit: "all" }}
							recyclingKey={person.id}
							cachePolicy="memory-disk"
							allowDownscaling
							priority="low"
						/>
					) : (
						<TvText variant="hero">{initialsOf(person.name)}</TvText>
					)}
				</View>
			</TvFocusable>
			<TvText variant="label" numberOfLines={1} style={{ textAlign: "center" }}>
				{person.name}
			</TvText>
			{character !== null ? (
				<TvText variant="caption" numberOfLines={1} style={{ textAlign: "center" }}>
					{character}
				</TvText>
			) : null}
		</View>
	);
});

export const TvCastShelf = memo(function TvCastShelf({
	cast,
	serverUrl,
	loadFailed,
	onRetry,
	onOpenPerson,
	onFocusSection,
}: {
	cast: readonly CastEntry[];
	serverUrl: string | undefined;
	loadFailed: boolean;
	onRetry: () => void;
	onOpenPerson: (personId: string) => void;
	onFocusSection: () => void;
}): ReactNode {
	if (cast.length === 0) {
		if (!loadFailed) return null;
		return (
			<View style={{ gap: tvMetrics.gap, paddingLeft: tvMetrics.contentX, alignItems: "flex-start" }}>
				<TvText variant="heading">{t().castTitle()}</TvText>
				<TvText variant="body">{t().errorGeneric()}</TvText>
				<TvButton label={t().retryButton()} primary onPress={onRetry} />
			</View>
		);
	}
	return (
		<View style={{ gap: tvMetrics.gap }}>
			<TvText variant="heading" style={{ paddingLeft: tvMetrics.contentX }}>
				{t().castTitle()}
			</TvText>
			{staleErrorVisible({ queryFailed: loadFailed, hasData: cast.length > 0 }) ? (
				<View style={{ gap: tvMetrics.gap, paddingLeft: tvMetrics.contentX, alignItems: "flex-start" }}>
					<TvText variant="caption" color={tvColors.danger}>
						{t().errorGeneric()}
					</TvText>
					<TvButton label={t().retryButton()} onPress={onRetry} />
				</View>
			) : null}
			<FlatList
				removeClippedSubviews={false}
				fadingEdgeLength={tvMetrics.safeX}
				horizontal
				showsHorizontalScrollIndicator={false}
				data={cast}
				keyExtractor={(entry) => entry.person.id}
				initialNumToRender={4}
				maxToRenderPerBatch={4}
				windowSize={3}
				updateCellsBatchingPeriod={50}
				getItemLayout={(_data, index) => ({ length: CAST_WIDTH, offset: tvMetrics.contentX + index * (CAST_WIDTH + 12), index })}
				contentContainerStyle={{ paddingLeft: tvMetrics.contentX, paddingRight: tvMetrics.safeX, paddingVertical: 8, gap: 12 }}
				renderItem={({ item }) => <TvCastCard entry={item} serverUrl={serverUrl} onOpen={onOpenPerson} onFocus={onFocusSection} />}
			/>
		</View>
	);
});
