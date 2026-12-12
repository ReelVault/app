import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import Clapperboard from "lucide-react-native/icons/clapperboard";
import { StyleSheet, View } from "react-native";
import { reelvault } from "@/common/api/runtime";
import { useServerUrl } from "@/common/features/browse/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { resolveImageUrl } from "@/common/lib/media-images";
import { layout, radius, spacing } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";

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
		queryFn: () => reelvault.companies.getAll({ limit: 200, fields: "id,name,imageId", sortBy: "name", sortOrder: "asc" }),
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
											<Image
												source={{ uri: logo }}
												style={styles.logo}
												contentFit="contain"
												transition={{ duration: 150, skipOnCacheHit: "all" }}
												recyclingKey={item.id}
												cachePolicy="memory-disk"
											/>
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
