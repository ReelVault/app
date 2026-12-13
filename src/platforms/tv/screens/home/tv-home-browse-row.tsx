import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { View } from "react-native";
import { collectionListFields, libraryFields } from "@/common/api/queries/fields";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { TvFocusable } from "@/platforms/tv/ui/tv-focusable";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

const TILE_WIDTH = 240;
const TILE_HEIGHT = 92;
const PREFETCH_DEBOUNCE_MS = 250;
const COLLECTIONS_PAGE_SIZE = 40;
const UPCOMING_LIMIT = 40;
const COLLECTIONS_STALE_TIME = 60_000;
const UPCOMING_STALE_TIME = 300_000;

type BrowseTileKey = "libraries" | "collections" | "upcoming";

// Mirrors fetchCollectionsPage in common/features/browse/hooks.ts with no name filter.
function fetchCollectionsPage(page: number) {
	return reelvault.collections.getAll({
		page,
		limit: COLLECTIONS_PAGE_SIZE,
		fields: collectionListFields,
	});
}

type CollectionsPage = Awaited<ReturnType<typeof fetchCollectionsPage>>;

// Keys, fetchers and staleTimes mirror each destination screen's hook exactly, so a landed prefetch is
// served from cache without changing the destination's loading or error states.
async function prefetchBrowseTile(key: BrowseTileKey): Promise<void> {
	try {
		switch (key) {
			case "libraries":
				await queryClient.query({
					queryKey: queryKeys.libraries,
					queryFn: () => reelvault.libraries.getAll({ fields: libraryFields }),
				});
				break;
			case "collections":
				await queryClient.infiniteQuery({
					queryKey: queryKeys.collections,
					initialPageParam: 1,
					getNextPageParam: (last: CollectionsPage, allPages: CollectionsPage[]) =>
						last.page < last.totalPages ? allPages.length + 1 : undefined,
					queryFn: ({ pageParam }: { pageParam: number }) => fetchCollectionsPage(pageParam),
					staleTime: COLLECTIONS_STALE_TIME,
				});
				break;
			case "upcoming":
				await queryClient.query({
					queryKey: ["upcoming", UPCOMING_LIMIT],
					queryFn: () => reelvault.discover.getUpcoming({ type: "any", limit: UPCOMING_LIMIT }),
					staleTime: UPCOMING_STALE_TIME,
				});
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
