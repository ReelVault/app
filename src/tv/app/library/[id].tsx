import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { metadataCardFields } from "@/client/queries/fields";
import { reelvault } from "@/client/runtime";
import { useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { metadataGridItem } from "@/tv/ui/tv-grid-item";
import { TvGridScreen, TvSortChips } from "@/tv/ui/tv-grid-screen";

const PAGE_SIZE = 36;
const SORTS = ["createdAt", "sortTitle"] as const;
type SortKey = (typeof SORTS)[number];

function sortLabel(sort: SortKey): string {
	return sort === "createdAt" ? t().sortNewest() : t().sortTitle();
}

function fetchLibraryPage(libraryId: string, sort: SortKey, page: number) {
	return reelvault.metadata.getAll({
		libraryIds: libraryId,
		fields: metadataCardFields,
		sortBy: sort,
		sortOrder: sort === "createdAt" ? "desc" : "asc",
		limit: PAGE_SIZE,
		page,
	});
}

type LibraryPage = Awaited<ReturnType<typeof fetchLibraryPage>>;

export default function TvLibraryScreen() {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const libraryId = typeof id === "string" ? id : "";
	const libraryName = typeof name === "string" ? name : t().librariesTitle();
	const serverUrl = useServerUrl();
	const [sort, setSort] = useState<SortKey>("createdAt");
	const query = useInfiniteQuery({
		queryKey: ["metadata", "library", libraryId, sort],
		initialPageParam: 1,
		getNextPageParam: (last: LibraryPage, allPages: LibraryPage[]) => (last.page < last.totalPages ? allPages.length + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchLibraryPage(libraryId, sort, pageParam),
		enabled: libraryId.length > 0,
	});
	const items = (query.data?.pages ?? []).flatMap((page) => page.data.map((metadata) => metadataGridItem(serverUrl, metadata)));

	return (
		<TvGridScreen
			title={libraryName}
			items={items}
			onSelect={(item) => router.push(`/details/${item.id}`)}
			header={
				<TvSortChips<SortKey>
					label={t().filterSort()}
					options={SORTS.map((value) => ({ value, label: sortLabel(value) }))}
					value={sort}
					onChange={setSort}
				/>
			}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().libraryEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
			}}
			onBack={() => router.back()}
		/>
	);
}
