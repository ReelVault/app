import type { Genre } from "@reelvault/sdk/common";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Popcorn from "lucide-react-native/icons/popcorn";
import Star from "lucide-react-native/icons/star";
import { type ReactElement, type ReactNode, useRef, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, useWindowDimensions, View } from "react-native";

import { sortLabel, useGenres } from "@/common/features/browse/genre-hooks";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { LIBRARY_SORTS, type LibrarySort, selectedGenreLabel, useLibraryQuery } from "@/common/features/browse/library-hooks";
import { currentMessageLocale, t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { fontFamily } from "@/common/lib/fonts";
import { formatDecimalForLocale } from "@/common/lib/format";
import { type MediaCardItem, toCardItem } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { useHeroRotation } from "@/platforms/phone/ui/browse/use-hero-rotation";
import { OptionSheet, type SheetOption } from "@/platforms/phone/ui/option-sheet";
import { PagerDots } from "@/platforms/phone/ui/pager-dots";
import { POSTER_GRID_INSET, PosterGrid } from "@/platforms/phone/ui/poster-grid";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, layout, spacing, typography } from "@/platforms/phone/ui/tokens";

const HERO_SLIDES_MAX = 5;

type FilterKind = "genre" | "sort";

const styles = StyleSheet.create({
	hero: {
		aspectRatio: 1.2,
	},
	heroGradient: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
	},
	heroBottom: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.xl,
	},
	heroLabel: {
		textAlign: "center",
	},
	heroTitle: {
		fontSize: typography.display,
		fontFamily: fontFamily.title,
		textAlign: "center",
	},
	metaRow: {
		...rowStyle({ gap: "lg", align: "center", justify: "center" }),
	},
	filterRow: {
		minHeight: layout.touchTarget,
		marginTop: layout.sectionGap,
		marginBottom: spacing.md,
	},
	filterItem: {
		...rowStyle({ gap: "xs", align: "center" }),
		minHeight: layout.touchTarget,
	},
	headerInset: {
		paddingHorizontal: POSTER_GRID_INSET,
	},
	footer: {
		paddingVertical: spacing.lg,
	},
});

interface LibraryHeaderProps {
	slides: readonly MediaCardItem[];
	sort: LibrarySort;
	genres: readonly Genre[];
	genreId: string | undefined;
	selectedGenreName: string | undefined;
	onGenrePress: () => void;
	onSortPress: () => void;
	onSlidePress: (metadataId: string) => void;
}

function LibraryHeroSlide({ slide, width, onPress }: { slide: MediaCardItem; width: number; onPress: () => void }): ReactNode {
	const { colors } = useTheme();
	const heroUri = slide.backdropUrl ?? slide.posterUrl;
	return (
		<AppPressable style={[styles.hero, { width }]} onPress={onPress} accessibilityRole="button">
			{heroUri !== undefined ? (
				<Image source={{ uri: heroUri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} recyclingKey={slide.id} />
			) : null}
			<LinearGradient colors={["transparent", "rgba(6,6,6,0.45)", colors.background]} style={styles.heroGradient} />
			<Stack gap="sm" style={styles.heroBottom}>
				<AppText variant="heading" color={colors.accent} style={styles.heroLabel}>
					{t().homeRecentlyAdded()}
				</AppText>
				<AppText style={styles.heroTitle} color={colors.accent} numberOfLines={1}>
					{slide.title}
				</AppText>
				<View style={styles.metaRow}>
					{slide.releaseDate !== undefined && slide.releaseDate !== null ? (
						<AppText variant="label">{slide.releaseDate.slice(0, 4)}</AppText>
					) : null}
					{slide.rating !== undefined ? (
						<Row gap="xs" align="center">
							<Star size={iconSize.md} color={colors.warning} />
							<AppText variant="label">{formatDecimalForLocale(slide.rating, currentMessageLocale())}</AppText>
						</Row>
					) : null}
				</View>
			</Stack>
		</AppPressable>
	);
}

function LibraryHeader({
	slides,
	sort,
	genres,
	genreId,
	selectedGenreName,
	onGenrePress,
	onSortPress,
	onSlidePress,
}: LibraryHeaderProps): ReactNode {
	const { colors } = useTheme();
	const { width: windowWidth } = useWindowDimensions();
	const heroWidth = windowWidth - layout.screenX * 2;
	const heroRef = useRef<FlatList<MediaCardItem>>(null);
	const { activeIndex, onDotPress, onMomentumScrollEnd, onScrollBeginDrag } = useHeroRotation<MediaCardItem>({
		count: slides.length,
		pageWidth: heroWidth,
		listRef: heroRef,
	});
	const genreLabel = selectedGenreLabel(genres, genreId, selectedGenreName);

	return (
		<View>
			{slides.length > 0 ? (
				<>
					<FlatList
						ref={heroRef}
						horizontal
						pagingEnabled
						showsHorizontalScrollIndicator={false}
						data={slides}
						keyExtractor={(slide) => slide.id}
						getItemLayout={(_data, index) => ({ length: heroWidth, offset: heroWidth * index, index })}
						windowSize={3}
						initialNumToRender={1}
						maxToRenderPerBatch={1}
						removeClippedSubviews
						onScrollBeginDrag={onScrollBeginDrag}
						onMomentumScrollEnd={onMomentumScrollEnd}
						renderItem={({ item: slide }) => <LibraryHeroSlide slide={slide} width={heroWidth} onPress={() => onSlidePress(slide.id)} />}
					/>
					<PagerDots
						count={slides.length}
						activeIndex={activeIndex}
						labelFor={(index) => `${t().homeRecentlyAdded()} ${index + 1}`}
						onPress={onDotPress}
					/>
				</>
			) : null}
			<Row gap="xl" align="center" justify="center" style={styles.filterRow}>
				<AppPressable style={styles.filterItem} onPress={onGenrePress} accessibilityRole="button">
					<AppText variant="body">{t().genresTitle()}</AppText>
					{genreLabel !== undefined ? (
						<AppText variant="body" color={colors.accent}>
							{genreLabel}
						</AppText>
					) : null}
					<ChevronDown size={iconSize.md} color={colors.textPrimary} />
				</AppPressable>
				<AppPressable style={styles.filterItem} onPress={onSortPress} accessibilityRole="button">
					<AppText variant="body">{t().filterSort()}</AppText>
					<AppText variant="body" color={colors.accent}>
						{sortLabel(sort)}
					</AppText>
				</AppPressable>
			</Row>
		</View>
	);
}

interface FilterSheetProps {
	kind: FilterKind;
	genres: readonly Genre[];
	genresLoadFailed: boolean;
	onRetryGenres: () => void;
	genreId: string | undefined;
	sort: LibrarySort;
	onGenre: (genreId?: string) => void;
	onSort: (sort: LibrarySort) => void;
	onClose: () => void;
}

function FilterSheet({
	kind,
	genres,
	genresLoadFailed,
	onRetryGenres,
	genreId,
	sort,
	onGenre,
	onSort,
	onClose,
}: FilterSheetProps): ReactNode {
	const options: SheetOption[] =
		kind === "genre"
			? [
					{
						key: "all",
						label: t().genreAll(),
						selected: genreId === undefined,
						onPress: () => {
							onGenre();
							onClose();
						},
					},
					...genres.map((genre) => ({
						key: genre.id,
						label: genre.name,
						selected: genre.id === genreId,
						onPress: () => {
							onGenre(genre.id);
							onClose();
						},
					})),
				]
			: LIBRARY_SORTS.map((value) => ({
					key: value,
					label: sortLabel(value),
					selected: value === sort,
					onPress: () => {
						onSort(value);
						onClose();
					},
				}));
	return (
		<OptionSheet
			title={kind === "genre" ? t().genresTitle() : t().filterSort()}
			options={options}
			onClose={onClose}
			header={
				kind === "genre" && genresLoadFailed ? (
					<Stack gap="sm">
						<AppText variant="caption">{t().errorGeneric()}</AppText>
						<AppButton label={t().retryButton()} variant="ghost" onPress={onRetryGenres} />
					</Stack>
				) : undefined
			}
		/>
	);
}

export default function LibraryScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const libraryId = typeof id === "string" ? id : "";
	const libraryName = typeof name === "string" ? name : t().librariesTitle();
	const serverUrl = useServerUrl();
	const [sort, setSort] = useState<LibrarySort>("createdAt");
	const [genreId, setGenreId] = useState<string | undefined>();
	const [selectedGenreName, setSelectedGenreName] = useState<string | undefined>();
	const [sheet, setSheet] = useState<FilterKind | null>(null);
	const genresQuery = useGenres();
	const pickGenre = (nextGenreId?: string): void => {
		setGenreId(nextGenreId);
		setSelectedGenreName(nextGenreId === undefined ? undefined : genresQuery.data?.data.find((genre) => genre.id === nextGenreId)?.name);
	};
	const query = useLibraryQuery(libraryId, sort, { genreId });

	const items = flattenPages(query.data?.pages).map((item) => toCardItem(serverUrl, item));
	const slides = items.slice(0, HERO_SLIDES_MAX);
	const gridItems = items.slice(slides.length);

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
			<AppBar title={libraryName} onBack={() => router.back()} />
			<PosterGrid
				items={gridItems}
				onPressItem={(itemId) => router.push(`/details/${itemId}`)}
				onEndReached={() => {
					loadNextPage(query);
				}}
				ListFooterComponent={listFooter}
				ListHeaderComponent={
					<View style={styles.headerInset}>
						<LibraryHeader
							slides={slides}
							sort={sort}
							genres={genresQuery.data?.data ?? []}
							genreId={genreId}
							selectedGenreName={selectedGenreName}
							onGenrePress={() => setSheet("genre")}
							onSortPress={() => setSheet("sort")}
							onSlidePress={(metadataId) => router.push(`/details/${metadataId}`)}
						/>
					</View>
				}
				ListEmptyComponent={
					<QueryState
						loading={query.isLoading}
						failed={query.isError && items.length === 0}
						onRetry={() => detach(query.refetch())}
						retryResetKey={`${libraryId}|${sort}|${genreId ?? ""}`}
						empty={items.length === 0}
						icon={Popcorn}
						errorIcon={CloudOff}
						emptyTitle={genreId === undefined ? t().libraryEmpty() : t().browseEmpty()}
						emptyActionLabel={genreId === undefined ? undefined : t().filterClear()}
						onEmptyAction={genreId === undefined ? undefined : () => pickGenre()}
						skeleton={<SkeletonGrid rows={2} />}
					>
						{null}
					</QueryState>
				}
			/>
			{sheet !== null ? (
				<FilterSheet
					kind={sheet}
					genres={genresQuery.data?.data ?? []}
					genresLoadFailed={genresQuery.isError}
					onRetryGenres={() => detach(genresQuery.refetch())}
					genreId={genreId}
					sort={sort}
					onGenre={pickGenre}
					onSort={setSort}
					onClose={() => setSheet(null)}
				/>
			) : null}
		</Screen>
	);
}
