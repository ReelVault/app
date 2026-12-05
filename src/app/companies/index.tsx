import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import Clapperboard from "lucide-react-native/icons/clapperboard";
import { StyleSheet, View } from "react-native";
import { reelvault } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { resolveImageUrl } from "@/lib/media-images";
import { layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const GRID_GUTTER = spacing.xs;

const styles = StyleSheet.create({
	list: {
		marginHorizontal: -GRID_GUTTER,
	},
	listContent: {
		paddingBottom: spacing.xxl,
	},
	cell: {
		paddingHorizontal: GRID_GUTTER,
		marginBottom: layout.cardGap,
	},
	card: {
		height: 96,
		borderRadius: radius.md,
		borderWidth: layout.hairline,
		padding: spacing.md,
		alignItems: "center",
		justifyContent: "center",
		gap: spacing.xs,
	},
	logo: {
		width: "100%",
		height: 40,
	},
	name: {
		textAlign: "center",
	},
});

export default function CompaniesScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const query = useQuery({
		queryKey: ["companies", "list"],
		queryFn: () => reelvault.companies.getAll({ limit: 200, sortBy: "name", sortOrder: "asc" }),
		staleTime: 300_000,
	});
	const companies = query.data?.data ?? [];

	return (
		<Screen>
			<AppBar title={t().companiesTitle()} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError}
				onRetry={() => detach(query.refetch())}
				empty={companies.length === 0}
				icon={Clapperboard}
				emptyTitle={t().companiesEmpty()}
			>
				<FlashList
					data={companies}
					numColumns={2}
					keyExtractor={(item) => item.id}
					style={styles.list}
					contentContainerStyle={styles.listContent}
					renderItem={({ item }) => {
						const logo = item.imageId !== null ? resolveImageUrl(serverUrl, item.imageId, { width: 320 }) : undefined;
						return (
							<View style={styles.cell}>
								<AppPressable
									style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}
									onPress={() => router.push({ pathname: `/companies/${item.id}`, params: { name: item.name } })}
									accessibilityLabel={item.name}
								>
									{logo !== undefined ? (
										<>
											<Image source={{ uri: logo }} style={styles.logo} contentFit="contain" transition={150} recyclingKey={item.id} />
											<AppText variant="caption" numberOfLines={1}>
												{item.name}
											</AppText>
										</>
									) : (
										<AppText variant="heading" numberOfLines={2} style={styles.name}>
											{item.name}
										</AppText>
									)}
								</AppPressable>
							</View>
						);
					}}
				/>
			</QueryState>
		</Screen>
	);
}
