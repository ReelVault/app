import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { reelvault } from "@/common/api/runtime";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

const TILE_COLUMNS = 4;

export default function TvCompaniesScreen() {
	const router = useRouter();
	const query = useQuery({
		queryKey: ["companies", "list"],
		queryFn: () => reelvault.companies.getAll({ limit: 200, fields: "id,name,imageId", sortBy: "name", sortOrder: "asc" }),
		staleTime: 300_000,
	});
	const items = (query.data?.data ?? []).map((company) => ({ id: company.id, title: company.name }));

	return (
		<TvGridScreen
			title={t().companiesTitle()}
			variant="tile"
			columns={TILE_COLUMNS}
			items={items}
			onSelect={(item) => router.push({ pathname: `/companies/${item.id}`, params: { name: item.title } })}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			emptyMessage={t().companiesEmpty()}
			onBack={() => router.back()}
		/>
	);
}
