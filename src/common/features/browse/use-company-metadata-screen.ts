import { useInfiniteQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { cardImagesInclude, metadataCardFields } from "@/common/api/queries/fields";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useServerUrl } from "@/common/features/browse/hooks";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";

const COMPANY_TITLES_PAGE_SIZE = 36;

function fetchCompanyTitlesPage(companyId: string, cursor: string | undefined) {
	return reelvault.metadata.getAll({
		companyIds: companyId,
		fields: metadataCardFields,
		include: cardImagesInclude,
		// These grids draw posters only; backdrops and logos stay on the server.
		imageTypes: "poster",
		sortBy: "sortTitle",
		sortOrder: "asc",
		limit: COMPANY_TITLES_PAGE_SIZE,
		...(typeof cursor === "string" ? { cursor } : {}),
	});
}

/**
 * Shared state of the company pages: the route params, the server URL, the
 * paged title query and the display title. Each platform renders it with its
 * own grid.
 */
export function useCompanyMetadataScreen() {
	const ready = useSessionStore((state) => state.status === "ready");
	const router = useRouter();
	const serverUrl = useServerUrl();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const companyId = typeof id === "string" ? id : "";
	const title = typeof name === "string" ? name : t().companiesTitle();
	const query = useInfiniteQuery({
		queryKey: queryKeys.companyTitles(companyId),
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }: { pageParam: string | undefined }) => fetchCompanyTitlesPage(companyId, pageParam),
		getNextPageParam: (last) => last.nextCursor,
		enabled: ready && companyId.length > 0,
		staleTime: 60_000,
	});

	return { router, serverUrl, title, query, companyId };
}
