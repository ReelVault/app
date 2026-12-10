import type { Genre } from "@reelvault/sdk/common";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import CloudOff from "lucide-react-native/icons/cloud-off";
import Popcorn from "lucide-react-native/icons/popcorn";
import Star from "lucide-react-native/icons/star";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import { metadataCardFields } from "@/client/queries/fields";
import { reelvault } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { OptionSheet, type SheetOption } from "@/components/ui/option-sheet";
import { PagerDots } from "@/components/ui/pager-dots";
import { POSTER_GRID_INSET, PosterGrid } from "@/components/ui/poster-grid";
import { QueryState } from "@/components/ui/query-state";
import { Row } from "@/components/ui/row";
import { rowStyle } from "@/components/ui/row-style";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
import { useGenres } from "@/features/browse/genre-hooks";
import { useServerUrl } from "@/features/browse/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { fontFamily } from "@/lib/fonts";
import { type MediaCardItem, toCardItem } from "@/lib/media-images";
import { iconSize, layout, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const PAGE_SIZE = 36;
const HERO_ROTATION_MS = 6000;
const HERO_SLIDES_MAX = 5;

const SORTS = ["createdAt", "sortTitle"] as const;
type SortKey = (typeof SORTS)[number];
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
});

function sortLabel(sort: SortKey): string {
	return sort === "createdAt" ? t().sortNewest() : t().sortTitle();
}

function fetchLibraryPage(libraryId: string, sort: SortKey, page: number, genreId?: string) {
	return reelvault.metadata.getAll({
		libraryIds: libraryId,
		...(genreId !== undefined ? { genreIds: genreId } : {}),
		fields: metadataCardFields,
		sortBy: sort,
		sortOrder: sort === "createdAt" ? "desc" : "asc",
		limit: PAGE_SIZE,
		page,
	});
}

type LibraryPage = Awaited<ReturnType<typeof fetchLibraryPage>>;

interface LibraryHeaderProps {
	slides: readonly MediaCardItem[];
	heroIndex: number;
	sort: SortKey;
	genres: readonly Genre[];
	genreId: string | undefined;
	onGenrePress: () => void;
	onSortPress: () => void;
	onSlidePress: (metadataId: string) => void;
	onSlideChange: (index: number) => void;
	onHeroDragStart: () => void;
	onDotPress: (index: number) => void;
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
							<AppText variant="label">{slide.rating.toFixed(1)}</AppText>
						</Row>
					) : null}
				</View>
			</Stack>
		</AppPressable>
	);
}

function LibraryHeader({
	slides,
	heroIndex,
	sort,
	genres,
	genreId,
	onGenrePress,
	onSortPress,
	onSlidePress,
	onSlideChange,
	onHeroDragStart,
	onDotPress,
}: LibraryHeaderProps): ReactNode {
	const { colors } = useTheme();
	const { width: windowWidth } = useWindowDimensions();
	const heroWidth = windowWidth - layout.screenX * 2;
	const heroRef = useRef<FlatList<MediaCardItem>>(null);
	const activeIndex = slides.length === 0 ? 0 : heroIndex % slides.length;
	const selectedGenre = genres.find((genre) => genre.id === genreId);

	useEffect(() => {
		heroRef.current?.scrollToOffset({ offset: activeIndex * heroWidth, animated: true });
	}, [activeIndex, heroWidth]);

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
						onScrollBeginDrag={onHeroDragStart}
						onMomentumScrollEnd={(event) => {
							onSlideChange(Math.round(event.nativeEvent.contentOffset.x / heroWidth));
						}}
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
					{selectedGenre !== undefined ? (
						<AppText variant="body" color={colors.accent}>
							{selectedGenre.name}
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
	genreId: string | undefined;
	sort: SortKey;
	onGenre: (genreId?: string) => void;
	onSort: (sort: SortKey) => void;
	onClose: () => void;
}

function FilterSheet({ kind, genres, genreId, sort, onGenre, onSort, onClose }: FilterSheetProps): ReactNode {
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
			: SORTS.map((value) => ({
					key: value,
					label: sortLabel(value),
					selected: value === sort,
					onPress: () => {
						onSort(value);
						onClose();
					},
				}));
	return <OptionSheet title={kind === "genre" ? t().genresTitle() : t().filterSort()} options={options} onClose={onClose} />;
}

export default function LibraryScreen() {
	const router = useRouter();
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const libraryId = typeof id === "string" ? id : "";
	const libraryName = typeof name === "string" ? name : t().librariesTitle();
	const serverUrl = useServerUrl();
	const [sort, setSort] = useState<SortKey>("createdAt");
	const [genreId, setGenreId] = useState<string | undefined>();
	const [sheet, setSheet] = useState<FilterKind | null>(null);
	const [heroIndex, setHeroIndex] = useState(0);
	const rotationRef = useRef<ReturnType<typeof setInterval> | null>(null);
	const genresQuery = useGenres();
	const queryKey = ["metadata", "library", libraryId, sort, genreId] as const;

	const query = useInfiniteQuery({
		queryKey,
		initialPageParam: 1,
		getNextPageParam: (last: LibraryPage, allPages: LibraryPage[]) => (last.page < last.totalPages ? allPages.length + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchLibraryPage(libraryId, sort, pageParam, genreId),
		enabled: libraryId.length > 0,
	});

	const items = (query.data?.pages ?? []).flatMap((page) => page.data.map((item) => toCardItem(serverUrl, item)));
	const slides = items.slice(0, HERO_SLIDES_MAX);
	const gridItems = items.slice(slides.length);
	const stopRotation = useCallback(() => {
		if (rotationRef.current !== null) clearInterval(rotationRef.current);
		rotationRef.current = null;
	}, []);

	const startRotation = useCallback(() => {
		if (rotationRef.current !== null) clearInterval(rotationRef.current);
		if (slides.length < 2) return;
		rotationRef.current = setInterval(() => {
			setHeroIndex((index) => index + 1);
		}, HERO_ROTATION_MS);
	}, [slides.length]);

	useEffect(() => {
		startRotation();
		return () => {
			if (rotationRef.current !== null) clearInterval(rotationRef.current);
		};
	}, [startRotation]);

	const onDotPress = useCallback(
		(index: number) => {
			setHeroIndex(index);
			startRotation();
		},
		[startRotation],
	);

	const onSlideChange = useCallback(
		(index: number) => {
			setHeroIndex(index);
			startRotation();
		},
		[startRotation],
	);

	return (
		<Screen>
			<AppBar title={libraryName} onBack={() => router.back()} />
			<PosterGrid
				items={gridItems}
				onPressItem={(itemId) => router.push(`/details/${itemId}`)}
				onEndReached={() => {
					if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
				}}
				ListHeaderComponent={
					<View style={styles.headerInset}>
						<LibraryHeader
							slides={slides}
							heroIndex={heroIndex}
							sort={sort}
							genres={genresQuery.data?.data ?? []}
							genreId={genreId}
							onGenrePress={() => setSheet("genre")}
							onSortPress={() => setSheet("sort")}
							onSlidePress={(metadataId) => router.push(`/details/${metadataId}`)}
							onSlideChange={onSlideChange}
							onHeroDragStart={stopRotation}
							onDotPress={onDotPress}
						/>
					</View>
				}
				ListEmptyComponent={
					<QueryState
						loading={query.isLoading}
						failed={query.isError}
						onRetry={() => detach(query.refetch())}
						empty
						icon={Popcorn}
						errorIcon={CloudOff}
						emptyTitle={t().libraryEmpty()}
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
					genreId={genreId}
					sort={sort}
					onGenre={(genre) => setGenreId(genre)}
					onSort={setSort}
					onClose={() => setSheet(null)}
				/>
			) : null}
		</Screen>
	);
}
