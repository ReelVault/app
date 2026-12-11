import { useRouter } from "expo-router";
import { useGenres } from "@/common/features/browse/genre-hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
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
			emptyMessage={t().genresEmpty()}
			onBack={() => router.back()}
		/>
	);
}
