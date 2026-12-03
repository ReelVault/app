import { useRouter } from "expo-router";
import Film from "lucide-react-native/icons/film";
import { StyleSheet } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { ListCard } from "@/components/ui/list-card";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import { useGenres } from "@/features/browse/genre-hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { layout, spacing } from "@/lib/theme";

const styles = StyleSheet.create({
	list: {
		paddingHorizontal: layout.screenX,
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
				failed={query.isError}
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
