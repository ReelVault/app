import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import Tags from "lucide-react-native/icons/tags";
import { metadataCardFields } from "@/client/queries/fields";
import { reelvault } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { PosterGrid } from "@/components/ui/poster-grid";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { toCardItem } from "@/lib/media-images";

export default function KeywordScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const keywordId = typeof id === "string" ? id : "";
	const query = useQuery({
		queryKey: ["keywords", "metadata", keywordId],
		queryFn: () =>
			reelvault.metadata.getAll({ keywordIds: keywordId, fields: metadataCardFields, sortBy: "popularity", sortOrder: "desc", limit: 100 }),
		enabled: keywordId.length > 0,
		staleTime: 60_000,
	});
	const items = (query.data?.data ?? []).map((item) => toCardItem(serverUrl, item));

	return (
		<Screen>
			<AppBar title={name ?? t().keywordsTitle()} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError}
				onRetry={() => detach(query.refetch())}
				empty={items.length === 0}
				icon={Tags}
				emptyTitle={t().emptyGeneric()}
				skeleton={<SkeletonGrid rows={3} />}
			>
				<PosterGrid items={items} onPressItem={(metadataId) => router.push(`/details/${metadataId}`)} />
			</QueryState>
		</Screen>
	);
}
