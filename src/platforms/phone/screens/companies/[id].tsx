import Clapperboard from "lucide-react-native/icons/clapperboard";
import type { ReactElement } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { useCompanyMetadataScreen } from "@/common/features/browse/use-company-metadata-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { toCardItem } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { PosterGrid } from "@/platforms/phone/ui/poster-grid";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	footer: {
		paddingVertical: spacing.lg,
	},
});

export default function CompanyScreen() {
	const { router, serverUrl, title, query, companyId } = useCompanyMetadataScreen();
	const { colors } = useTheme();
	const items = flattenPages(query.data?.pages).map((item) => toCardItem(serverUrl, item));

	let listFooter: ReactElement | null = null;
	if (query.isFetchingNextPage) {
		listFooter = <ActivityIndicator color={colors.accent} style={styles.footer} />;
	} else if (query.isError && items.length > 0) {
		listFooter = (
			<View style={styles.footer}>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => retryLoadedPages(query)} />
			</View>
		);
	}

	return (
		<Screen>
			<AppBar title={title} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError && items.length === 0}
				onRetry={() => detach(query.refetch())}
				retryResetKey={companyId}
				empty={items.length === 0}
				icon={Clapperboard}
				emptyTitle={t().emptyGeneric()}
				skeleton={<SkeletonGrid rows={3} />}
			>
				<PosterGrid
					items={items}
					onPressItem={(metadataId) => router.push(`/details/${metadataId}`)}
					onEndReached={() => {
						loadNextPage(query);
					}}
					ListFooterComponent={listFooter}
				/>
			</QueryState>
		</Screen>
	);
}
