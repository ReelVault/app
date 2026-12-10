import { useCompanyMetadataScreen } from "@/features/browse/use-company-metadata-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { metadataGridItem } from "@/tv/ui/tv-grid-item";
import { TvGridScreen } from "@/tv/ui/tv-grid-screen";

export default function TvCompanyScreen() {
	const { router, serverUrl, title, query } = useCompanyMetadataScreen();
	const items = (query.data ?? []).map((metadata) => metadataGridItem(serverUrl, metadata));

	return (
		<TvGridScreen
			title={title}
			items={items}
			onSelect={(item) => router.push(`/details/${item.id}`)}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().emptyGeneric()}
			onBack={() => router.back()}
		/>
	);
}
