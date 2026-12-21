import { useRouter } from "expo-router";

import { useCompanies } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

const TILE_COLUMNS = 4;

export default function TvCompaniesScreen() {
	const router = useRouter();
	const query = useCompanies();
	const items = flattenPages(query.data?.pages).map((company) => ({ id: company.id, title: company.name }));

	return (
		<TvGridScreen
			title={t().companiesTitle()}
			variant="tile"
			columns={TILE_COLUMNS}
			items={items}
			onSelect={(item) => router.push({ pathname: `/companies/${item.id}`, params: { name: item.title } })}
			loading={query.isLoading}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(query);
			}}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={() => retryLoadedPages(query)}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().companiesEmpty()}
		/>
	);
}
