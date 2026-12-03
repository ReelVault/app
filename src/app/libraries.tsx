import type { LibraryType } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import Film from "lucide-react-native/icons/film";
import FolderOpen from "lucide-react-native/icons/folder-open";
import Layers from "lucide-react-native/icons/layers";
import Tv from "lucide-react-native/icons/tv";
import { StyleSheet, View } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { ListCard } from "@/components/ui/list-card";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { useLibraries } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { iconSize, layout, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	body: {
		gap: layout.sectionGap,
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.xxl,
	},
	list: {
		gap: spacing.md,
	},
	links: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: spacing.sm,
	},
});

function libraryIcon(type: LibraryType, color: string) {
	if (type === "movies") return <Film size={iconSize.md} color={color} />;
	if (type === "local_videos") return <FolderOpen size={iconSize.md} color={color} />;
	return <Tv size={iconSize.md} color={color} />;
}

function libraryTypeLabel(type: LibraryType) {
	if (type === "movies") return t().libraryTypeMovies();
	if (type === "local_videos") return t().libraryTypeLocalVideos();
	return t().libraryTypeTvShows();
}

export default function LibrariesScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const query = useLibraries();
	const libraries = query.data?.data ?? [];

	return (
		<Screen scroll>
			<AppBar title={t().librariesTitle()} onBack={() => router.back()} />
			<View style={styles.body}>
				<QueryState
					loading={query.isLoading}
					failed={query.isError}
					onRetry={() => detach(query.refetch())}
					empty={libraries.length === 0}
					icon={Film}
					emptyTitle={t().libraryEmpty()}
				>
					<View style={styles.list}>
						{libraries.map((library) => (
							<ListCard
								key={library.id}
								title={library.name}
								subtitle={libraryTypeLabel(library.type)}
								leading={libraryIcon(library.type, colors.accent)}
								onPress={() => router.push({ pathname: `/library/${library.id}`, params: { name: library.name } })}
							/>
						))}
					</View>
				</QueryState>
				<View style={styles.links}>
					<AppButton
						label={t().genresTitle()}
						variant="ghost"
						icon={<Layers size={iconSize.md} color={colors.accent} />}
						onPress={() => router.push("/genres")}
					/>
					<AppButton
						label={t().collectionsTitle()}
						variant="ghost"
						icon={<FolderOpen size={iconSize.md} color={colors.accent} />}
						onPress={() => router.push("/collections")}
					/>
				</View>
			</View>
		</Screen>
	);
}
