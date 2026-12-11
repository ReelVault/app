import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { reelvault } from "@/common/api/runtime";
import { useServerUrl } from "@/common/features/browse/hooks";
import { t } from "@/common/i18n/messages";

/**
 * Shared state of the company pages: the route params, the server URL, the
 * bounded metadata query and the display title. Each platform renders it with
 * its own grid.
 */
export function useCompanyMetadataScreen() {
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

	return { router, serverUrl, title, query };
}
