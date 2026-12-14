import type { LibraryType } from "@reelvault/sdk/common";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import Film from "lucide-react-native/icons/film";
import FolderOpen from "lucide-react-native/icons/folder-open";
import Layers from "lucide-react-native/icons/layers";
import ListVideo from "lucide-react-native/icons/list-video";
import Tv from "lucide-react-native/icons/tv";
import { StyleSheet, View } from "react-native";
import { useLibraries } from "@/common/features/browse/hooks";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { resolveImageUrl } from "@/common/lib/media-images";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { ListCard } from "@/platforms/phone/ui/list-card";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { Screen } from "@/platforms/phone/ui/screen";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, layout, radius, spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	body: {
		gap: layout.sectionGap,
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
	if (imageUri)
		return (
			<Image
				source={{ uri: imageUri }}
				style={styles.image}
				contentFit="cover"
				transition={{ duration: 150, skipOnCacheHit: "all" }}
				cachePolicy="memory-disk"
			/>
		);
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
					failed={query.isError && libraries.length === 0}
					onRetry={() => detach(query.refetch())}
					empty={libraries.length === 0}
					icon={Film}
					emptyTitle={t().libraryEmpty()}
				>
					<View style={styles.list}>
						{staleErrorVisible({ queryFailed: query.isError, hasData: libraries.length > 0 }) ? (
							<Stack gap="sm">
								<AppText variant="caption">{t().errorGeneric()}</AppText>
								<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(query.refetch())} />
							</Stack>
						) : null}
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
					<AppButton
						label={t().playlistsTitle()}
						variant="ghost"
						icon={<ListVideo size={iconSize.md} color={colors.accent} />}
						onPress={() => router.push("/playlists")}
					/>
				</Row>
			</View>
		</Screen>
	);
}
