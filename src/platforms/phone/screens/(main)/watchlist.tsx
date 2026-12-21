import { useRouter } from "expo-router";
import Bookmark from "lucide-react-native/icons/bookmark";
import type { ReactElement } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useServerUrl, useWatchlist } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { toCardItem } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { PosterGrid } from "@/platforms/phone/ui/poster-grid";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";
import { spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	count: {
		marginBottom: spacing.md,
	},
	footer: {
		paddingVertical: spacing.lg,
	},
});

export default function WatchlistScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const query = useWatchlist();
	const items = flattenPages(query.data?.pages).map((item) => toCardItem(serverUrl, item));
	const total = query.data?.pages[0]?.total ?? items.length;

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
			<AppBar title={t().tabMyList()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError && items.length === 0}
				onRetry={() => detach(query.refetch())}
				empty={items.length === 0}
				icon={Bookmark}
				emptyTitle={t().watchlistEmpty()}
				emptyActionLabel={t().searchTitle()}
				onEmptyAction={() => router.navigate("/search")}
			>
				<AppText variant="caption" style={styles.count}>
					{t().watchlistCount(total)}
				</AppText>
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
