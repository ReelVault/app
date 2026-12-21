import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";

import { sortLabel } from "@/common/features/browse/genre-hooks";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { LIBRARY_SORTS, type LibrarySort, useLibraryQuery } from "@/common/features/browse/library-hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { metadataGridItem, type TvGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvGridScreen, TvSortChips } from "@/platforms/tv/ui/tv-grid-screen";

export default function TvLibraryScreen() {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const libraryId = typeof id === "string" ? id : "";
	const libraryName = typeof name === "string" ? name : t().librariesTitle();
	const serverUrl = useServerUrl();
	const [sort, setSort] = useState<LibrarySort>("createdAt");
	const query = useLibraryQuery(libraryId, sort);
	const items = useMemo(
		() => flattenPages(query.data?.pages).map((metadata) => metadataGridItem(serverUrl, metadata)),
		[query.data?.pages, serverUrl],
	);
	const handleSelect = useCallback((item: TvGridItem) => router.push(`/details/${item.id}`), [router]);
	const sortOptions = useMemo(() => LIBRARY_SORTS.map((value) => ({ value, label: sortLabel(value) })), []);

	return (
		<TvGridScreen
			title={libraryName}
			items={items}
			onSelect={handleSelect}
			header={<TvSortChips<LibrarySort> label={t().filterSort()} options={sortOptions} value={sort} onChange={setSort} />}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			retryResetKey={`${libraryId}|${sort}`}
			emptyMessage={t().libraryEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(query);
			}}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={() => retryLoadedPages(query)}
		/>
	);
}
