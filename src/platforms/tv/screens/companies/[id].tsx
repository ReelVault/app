import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { useCompanyMetadataScreen } from "@/common/features/browse/use-company-metadata-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { metadataGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

export default function TvCompanyScreen() {
	const { router, serverUrl, title, query, companyId } = useCompanyMetadataScreen();
	const items = flattenPages(query.data?.pages).map((metadata) => metadataGridItem(serverUrl, metadata));

	return (
		<TvGridScreen
			title={title}
			items={items}
			onSelect={(item) => router.push(`/details/${item.id}`)}
			loading={query.isLoading}
			loadingMore={query.isFetchingNextPage}
			onEndReached={() => {
				loadNextPage(query);
			}}
			moreFailed={query.isError && items.length > 0}
			onRetryMore={() => retryLoadedPages(query)}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			retryResetKey={companyId}
			emptyMessage={t().emptyGeneric()}
		/>
	);
}
