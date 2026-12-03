import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { metadataCardFields } from "@/client/queries/fields";
import { reelvault } from "@/client/runtime";
import { useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { metadataGridItem, TvGridScreen } from "@/tv/ui/tv-grid-screen";

const KEYWORD_PAGE_LIMIT = 100;

export default function TvKeywordScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const keywordId = typeof id === "string" ? id : "";
	const title = typeof name === "string" ? name : t().keywordsTitle();
	const query = useQuery({
		queryKey: ["keywords", "metadata", keywordId],
		queryFn: () =>
			reelvault.metadata.getAll({
				keywordIds: keywordId,
				fields: metadataCardFields,
				sortBy: "popularity",
				sortOrder: "desc",
				limit: KEYWORD_PAGE_LIMIT,
			}),
		enabled: keywordId.length > 0,
		staleTime: 60_000,
	});
	const items = (query.data?.data ?? []).map((metadata) => metadataGridItem(serverUrl, metadata));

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
