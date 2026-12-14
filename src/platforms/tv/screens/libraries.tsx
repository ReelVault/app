import type { LibraryType } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import FolderOpen from "lucide-react-native/icons/folder-open";
import Layers from "lucide-react-native/icons/layers";
import ListVideo from "lucide-react-native/icons/list-video";
import { StyleSheet, View } from "react-native";
import { useLibraries } from "@/common/features/browse/hooks";
import { retryLoadedPages } from "@/common/features/browse/infinite-list";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvGridScreen } from "@/platforms/tv/ui/tv-grid-screen";

const LIBRARY_COLUMNS = 3;

const styles = StyleSheet.create({
	shortcuts: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: 12,
		paddingBottom: 12,
	},
});

function libraryTypeLabel(type: LibraryType): string {
	if (type === "movies") return t().libraryTypeMovies();
	if (type === "local_videos") return t().libraryTypeLocalVideos();
	return t().libraryTypeTvShows();
}

export default function TvLibrariesScreen() {
	const router = useRouter();
	const query = useLibraries();
	const libraries = query.data?.data ?? [];
	const items = libraries.map((library) => ({
		id: library.id,
		title: library.name,
		subtitle: libraryTypeLabel(library.type),
	}));

	return (
		<TvGridScreen
			title={t().librariesTitle()}
			variant="tile"
			columns={LIBRARY_COLUMNS}
			items={items}
			header={
				<View style={styles.shortcuts}>
					<TvButton label={t().genresTitle()} icon={Layers} onPress={() => router.push("/genres")} />
					<TvButton label={t().collectionsTitle()} icon={FolderOpen} onPress={() => router.push("/collections")} />
					<TvButton label={t().playlistsTitle()} icon={ListVideo} onPress={() => router.push("/playlists")} />
				</View>
			}
			onSelect={(item) => router.push({ pathname: `/library/${item.id}`, params: { name: item.title } })}
			loading={query.isLoading}
			failed={query.isError}
			onRetry={() => detach(query.refetch())}
			moreFailed={staleErrorVisible({ queryFailed: query.isError, hasData: items.length > 0 })}
			onRetryMore={() => retryLoadedPages(query)}
			emptyMessage={t().libraryEmpty()}
		/>
	);
}
