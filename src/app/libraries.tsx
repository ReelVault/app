import type { LibraryType } from "@reelvault/sdk/common";
import { Image } from "expo-image";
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
import { Row } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { useLibraries } from "@/features/browse/hooks";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { resolveImageUrl } from "@/lib/media-images";
import { iconSize, layout, radius, spacing } from "@/lib/theme";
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
	image: {
		position: "absolute",
		top: 0,
		right: 0,
		bottom: 0,
		left: 0,
		borderRadius: radius.sm,
	},
});

function libraryIcon(type: LibraryType, color: string) {
	if (type === "movies") return <Film size={iconSize.md} color={color} />;
	if (type === "local_videos") return <FolderOpen size={iconSize.md} color={color} />;
	return <Tv size={iconSize.md} color={color} />;
}

function libraryLeading(library: { type: LibraryType; imageId: string | null }, serverUrl: string | undefined, color: string) {
	const imageUri = library.imageId ? resolveImageUrl(serverUrl, library.imageId, { width: 96 }) : undefined;
	if (imageUri) return <Image source={{ uri: imageUri }} style={styles.image} contentFit="cover" transition={150} />;
	return libraryIcon(library.type, color);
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
	const serverUrl = useSessionStore((state) => state.serverUrl);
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
								leading={libraryLeading(library, serverUrl, colors.accent)}
								onPress={() => router.push({ pathname: `/library/${library.id}`, params: { name: library.name } })}
							/>
						))}
					</View>
				</QueryState>
				<Row gap="sm" wrap>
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
				</Row>
			</View>
		</Screen>
	);
}
