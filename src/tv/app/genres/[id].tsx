import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { type GenreSort, useGenre, useGenreItems } from "@/features/browse/genre-hooks";
import { useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { metadataGridItem } from "@/tv/ui/tv-grid-item";
import { TvGridScreen, TvSortChips } from "@/tv/ui/tv-grid-screen";

const SORTS: readonly GenreSort[] = ["createdAt", "sortTitle"];

function sortLabel(sort: GenreSort): string {
	return sort === "createdAt" ? t().sortNewest() : t().sortTitle();
}

export default function TvGenreScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const genreId = typeof id === "string" ? id : "";
	const genreQuery = useGenre(genreId);
	const paramName = typeof name === "string" ? name : undefined;
	const title = paramName ?? genreQuery.data?.name ?? t().genresTitle();
	const [sort, setSort] = useState<GenreSort>("createdAt");
	const query = useGenreItems(genreId, sort);
	const items = (query.data?.pages ?? []).flatMap((page) => page.data.map((metadata) => metadataGridItem(serverUrl, metadata)));

	return (
		<TvGridScreen
			title={title}
			items={items}
			onSelect={(item) => router.push(`/details/${item.id}`)}
			header={
				<TvSortChips<GenreSort>
					label={t().filterSort()}
					options={SORTS.map((value) => ({ value, label: sortLabel(value) }))}
					value={sort}
					onChange={setSort}
				/>
			}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().genresEmpty()}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
			}}
			onBack={() => router.back()}
		/>
	);
}
