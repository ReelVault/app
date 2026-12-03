import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { reelvault } from "@/client/runtime";
import { useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { metadataGridItem, TvGridScreen } from "@/tv/ui/tv-grid-screen";

export default function TvCompanyScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const companyId = typeof id === "string" ? id : "";
	const title = typeof name === "string" ? name : t().companiesTitle();
	const query = useQuery({
		queryKey: ["companies", "metadata", companyId],
		queryFn: () => reelvault.companies.getMetadata(companyId, { limit: 100 }),
		enabled: companyId.length > 0,
		staleTime: 60_000,
	});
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
