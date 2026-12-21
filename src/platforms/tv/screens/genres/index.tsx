import { useRouter } from "expo-router";

import { useGenres } from "@/common/features/browse/genre-hooks";
import { retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

export default function TvGenresScreen() {
	const router = useRouter();
	const query = useGenres();
	const items = (query.data?.data ?? []).map((genre) => ({ id: genre.id, title: genre.name }));

	return (
		<TvGridScreen
			title={t().genresTitle()}
			variant="tile"
			items={items}
			onSelect={(item) => router.push({ pathname: `/genres/${item.id}`, params: { name: item.title } })}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			moreFailed={staleErrorVisible({ queryFailed: query.isError, hasData: items.length > 0 })}
			onRetryMore={() => retryLoadedPages(query)}
			emptyMessage={t().genresEmpty()}
		/>
	);
}
