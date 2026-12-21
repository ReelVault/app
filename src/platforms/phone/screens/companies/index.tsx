import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import Clapperboard from "lucide-react-native/icons/clapperboard";
import type { ReactElement } from "react";
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from "react-native";

import { useCompanies, useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { resolveImageUrl } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { responsiveColumns } from "@/platforms/phone/ui/responsive";
import { Screen } from "@/platforms/phone/ui/screen";
import { layout, radius, spacing } from "@/platforms/phone/ui/tokens";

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
	footer: {
		paddingVertical: spacing.lg,
	},
});

export default function CompaniesScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const { width, height } = useWindowDimensions();
	const numColumns = responsiveColumns(width, height, 2, 4);
	const query = useCompanies();
	const companies = flattenPages(query.data?.pages);

	let listFooter: ReactElement | null = null;
	if (query.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footer} />;
	} else if (query.isError && companies.length > 0) {
		listFooter = (
			<View style={styles.footer}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => retryLoadedPages(query)} />
			</View>
		);
	}

	return (
		<Screen>
			<AppBar title={t().companiesTitle()} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError && companies.length === 0}
				onRetry={() => detach(query.refetch())}
				empty={companies.length === 0}
				icon={Clapperboard}
				emptyTitle={t().companiesEmpty()}
			>
				<FlashList
					key={`companies-grid-${numColumns}`}
					data={companies}
					numColumns={numColumns}
					onEndReached={() => {
						loadNextPage(query);
					}}
					onEndReachedThreshold={0.5}
					ListFooterComponent={listFooter}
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
