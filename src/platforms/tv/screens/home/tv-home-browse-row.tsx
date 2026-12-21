import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { View } from "react-native";

import { queryClient } from "@/common/api/queries/query-client";
import { collectionsQueryOptions, librariesQueryOptions, upcomingQueryOptions } from "@/common/features/browse/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvText } from "@/platforms/tv/ui/tv-text";

const TILE_WIDTH = tvSize(240);
const TILE_HEIGHT = tvSize(92);
const PREFETCH_DEBOUNCE_MS = 250;

type BrowseTileKey = "libraries" | "collections" | "upcoming";

// Each tile prefetches through its destination hook's own query options, so a landed prefetch is served
// from cache without changing the destination's loading or error states.
async function prefetchBrowseTile(key: BrowseTileKey): Promise<void> {
	try {
		switch (key) {
			case "libraries":
				await queryClient.query(librariesQueryOptions());
				break;
			case "collections":
				await queryClient.infiniteQuery(collectionsQueryOptions());
				break;
			case "upcoming":
				await queryClient.infiniteQuery(upcomingQueryOptions());
				break;
			default:
				break;
		}
	} catch {
		// A failed prefetch leaves the destination to load (and fail) exactly as it would without it.
		noop();
	}
}

export function TvHomeBrowseRow({ onFocus }: { onFocus: () => void }) {
	const router = useRouter();
	const prefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const clearPendingPrefetch = useCallback(() => {
		if (prefetchTimerRef.current !== null) clearTimeout(prefetchTimerRef.current);
		prefetchTimerRef.current = null;
	}, []);

	useEffect(() => clearPendingPrefetch, [clearPendingPrefetch]);

	const schedulePrefetch = useCallback(
		(key: BrowseTileKey) => {
			clearPendingPrefetch();
			prefetchTimerRef.current = setTimeout(() => {
				prefetchTimerRef.current = null;
				detach(prefetchBrowseTile(key));
			}, PREFETCH_DEBOUNCE_MS);
		},
		[clearPendingPrefetch],
	);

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
					onFocus={() => {
						onFocus();
						schedulePrefetch(tile.key);
					}}
					onBlur={clearPendingPrefetch}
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
