import { useRouter } from "expo-router";
import Film from "lucide-react-native/icons/film";
import { StyleSheet } from "react-native";
import { useGenres } from "@/common/features/browse/genre-hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { ListCard } from "@/platforms/phone/ui/list-card";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";
import { Stack } from "@/platforms/phone/ui/stack";
import { spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	list: {
		paddingTop: spacing.md,
		paddingBottom: spacing.xxl,
	},
});

export default function GenresScreen() {
	const router = useRouter();
	const query = useGenres();
	const genres = query.data?.data ?? [];

	return (
		<Screen scroll>
			<AppBar title={t().genresTitle()} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError && genres.length === 0}
				onRetry={() => detach(query.refetch())}
				empty={genres.length === 0}
				icon={Film}
				emptyTitle={t().genresEmpty()}
			>
				<Stack gap="md" style={styles.list}>
					{genres.map((genre) => (
						<ListCard
							key={genre.id}
							title={genre.name}
							onPress={() => router.push({ pathname: `/genres/${genre.id}`, params: { name: genre.name } })}
						/>
					))}
				</Stack>
			</QueryState>
		</Screen>
	);
}
