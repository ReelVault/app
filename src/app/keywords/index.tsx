import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import Tags from "lucide-react-native/icons/tags";
import { StyleSheet, View } from "react-native";
import { reelvault } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { Chip } from "@/components/ui/chip";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { layout, spacing } from "@/lib/theme";

const styles = StyleSheet.create({
	chips: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: spacing.sm,
		paddingHorizontal: layout.screenX,
		paddingTop: spacing.md,
		paddingBottom: spacing.xxl,
	},
});

export default function KeywordsScreen() {
	const router = useRouter();
	const query = useQuery({
		queryKey: ["keywords", "list"],
		queryFn: () => reelvault.keywords.getAll({ limit: 300, sortBy: "name", sortOrder: "asc" }),
		staleTime: 300_000,
	});
	const keywords = query.data?.data ?? [];

	return (
		<Screen scroll>
			<AppBar title={t().keywordsTitle()} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError}
				onRetry={() => detach(query.refetch())}
				empty={keywords.length === 0}
				icon={Tags}
				emptyTitle={t().keywordsEmpty()}
			>
				<View style={styles.chips}>
					{keywords.map((keyword) => (
						<Chip
							key={keyword.id}
							label={keyword.name}
							onPress={() => router.push({ pathname: `/keywords/${keyword.id}`, params: { name: keyword.name } })}
						/>
					))}
				</View>
			</QueryState>
		</Screen>
	);
}
