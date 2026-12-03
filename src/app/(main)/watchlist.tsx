import { useRouter } from "expo-router";
import Bookmark from "lucide-react-native/icons/bookmark";
import { StyleSheet } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppText } from "@/components/ui/app-text";
import { PosterGrid } from "@/components/ui/poster-grid";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { useServerUrl, useWatchlist } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { toCardItem } from "@/lib/media-images";
import { layout, spacing } from "@/lib/theme";

const styles = StyleSheet.create({
	count: {
		paddingHorizontal: layout.screenX,
		marginBottom: spacing.md,
	},
});

export default function WatchlistScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const query = useWatchlist();
	const items = (query.data ?? []).map((item) => toCardItem(serverUrl, item));

	return (
		<Screen>
			<AppBar title={t().tabMyList()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError}
				onRetry={() => detach(query.refetch())}
				empty={items.length === 0}
				icon={Bookmark}
				emptyTitle={t().watchlistEmpty()}
				emptyActionLabel={t().searchTitle()}
				onEmptyAction={() => router.navigate("/search")}
			>
				<AppText variant="caption" style={styles.count}>
					{t().watchlistCount(items.length)}
				</AppText>
				<PosterGrid items={items} onPressItem={(metadataId) => router.push(`/details/${metadataId}`)} />
			</QueryState>
		</Screen>
	);
}
