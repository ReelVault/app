import { useRouter } from "expo-router";
import Film from "lucide-react-native/icons/film";
import { StyleSheet } from "react-native";

import { useGenres } from "@/common/features/browse/genre-hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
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
					{staleErrorVisible({ queryFailed: query.isError, hasData: genres.length > 0 }) ? (
						<Stack gap="sm">
							<AppText variant="caption">{t().errorGeneric()}</AppText>
							<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(query.refetch())} />
						</Stack>
					) : null}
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
