import type { SearchResult } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import { type ReactElement, useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useGenres } from "@/common/features/browse/genre-hooks";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import {
	browseGenresSectionVisible,
	groupResults,
	MIN_QUERY_LENGTH,
	openSearchResult,
	SEARCH_DEBOUNCE_MS,
	type SearchResultGroups,
	sidebarWindow,
	useCollectionSearch,
	useUniversalSearch,
} from "@/common/features/browse/search-hooks";
import { useSearchHistory } from "@/common/features/search/search-history-store";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { detach } from "@/common/lib/detach";
import { fontFamily } from "@/common/lib/fonts";
import { useDebouncedValue } from "@/common/lib/use-debounced-value";
import { tvBleed, tvColors, tvFont, tvMetrics } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import type { TvGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvPosterGrid } from "@/platforms/tv/ui/tv-grid-screen";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/platforms/tv/ui/tv-query-retry";
import { TvText } from "@/platforms/tv/ui/tv-text";

const SIDEBAR_WIDTH = 280;
const RESULT_COLUMNS = 4;
const SIDEBAR_CHIP_COUNT = 24;

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		flexDirection: "row",
		gap: 32,
		paddingTop: tvMetrics.safeTop,
		paddingLeft: tvMetrics.contentX,
		paddingRight: tvMetrics.safeX,
		backgroundColor: tvColors.background,
	},
	sidebar: {
		width: SIDEBAR_WIDTH + tvBleed.inner.paddingHorizontal * 2,
		marginHorizontal: tvBleed.outer.marginHorizontal,
		flexGrow: 0,
		flexShrink: 0,
	},
	sidebarContent: {
		gap: 20,
		paddingHorizontal: tvBleed.inner.paddingHorizontal,
		paddingVertical: 12,
	},
	input: {
		height: 36,
		paddingHorizontal: 14,
		paddingVertical: 0,
		borderRadius: tvMetrics.radius,
		borderWidth: tvMetrics.focusBorder,
		borderColor: tvColors.surfaceElevated,
		backgroundColor: tvColors.surface,
		color: tvColors.textPrimary,
		fontFamily: fontFamily.body,
		fontSize: tvFont.body,
		textAlignVertical: "center",
	},
	inputFocused: {
		borderColor: tvColors.focusFill,
	},
	section: {
		gap: 10,
	},
	chips: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: 10,
	},
	results: {
		flex: 1,
	},
	state: {
		alignItems: "center",
		gap: 16,
		paddingTop: 48,
	},
	centered: {
		textAlign: "center",
	},
	footer: {
		alignItems: "center",
		gap: 12,
		paddingVertical: 16,
	},
});

function SearchField({ value, onChangeText, onSubmit }: { value: string; onChangeText: (value: string) => void; onSubmit: () => void }) {
	const [focused, setFocused] = useState(false);
	return (
		<TextInput
			value={value}
			onChangeText={onChangeText}
			onSubmitEditing={onSubmit}
			placeholder={t().searchPlaceholder()}
			placeholderTextColor={tvColors.textSecondary}
			autoCapitalize="none"
			autoCorrect={false}
			returnKeyType="search"
			accessibilityLabel={t().searchPlaceholder()}
			onFocus={() => setFocused(true)}
			onBlur={() => setFocused(false)}
			style={[styles.input, focused && styles.inputFocused]}
		/>
	);
}

function emptyMessage(state: { hasQuery: boolean; loading: boolean; failed: boolean }): string {
	if (!state.hasQuery) return t().searchHint();
	if (state.loading) return t().loadingGeneric();
	if (state.failed) return t().errorGeneric();
	return t().searchNoResults();
}

function toTitleItem(serverUrl: string | undefined, result: SearchResult): TvGridItem {
	return {
		id: result.id,
		title: result.title,
		subtitle: result.year !== undefined ? String(result.year) : undefined,
		imageUrl: resolveAssetUrl(serverUrl, result.imagePath),
	};
}

interface ResultItem {
	id: string;
	title: string;
}

function ResultSection<T extends ResultItem>({
	title,
	results,
	onOpen,
}: {
	title: string;
	results: readonly T[];
	onOpen: (result: T) => void;
}) {
	const [visibleCount, setVisibleCount] = useState(SIDEBAR_CHIP_COUNT);
	if (results.length === 0) return null;
	const visible = sidebarWindow(results, visibleCount);
	return (
		<View style={styles.section}>
			<TvText variant="heading">{title}</TvText>
			<View style={styles.chips}>
				{visible.map((result) => (
					<TvButton key={result.id} label={result.title} onPress={() => onOpen(result)} />
				))}
			</View>
			{visibleCount < results.length ? (
				<TvButton label={t().searchLoadMore()} onPress={() => setVisibleCount((count) => count + SIDEBAR_CHIP_COUNT)} />
			) : null}
		</View>
	);
}

function QuerySidebar({
	total,
	groups,
	collections,
	collectionsFailed,
	onRetryCollections,
	onOpen,
	onOpenCollection,
}: {
	total: number | undefined;
	groups: SearchResultGroups;
	collections: readonly ResultItem[];
	collectionsFailed: boolean;
	onRetryCollections: () => void;
	onOpen: (result: SearchResult) => void;
	onOpenCollection: (collection: ResultItem) => void;
}) {
	return (
		<>
			{total !== undefined ? <TvText variant="body">{t().searchResultsCount(total)}</TvText> : null}
			<ResultSection title={t().searchCollections()} results={collections} onOpen={onOpenCollection} />
			{collectionsFailed ? (
				<View style={styles.section}>
					<TvText variant="caption" color={tvColors.danger}>
						{t().errorGeneric()}
					</TvText>
					<TvButton label={t().retryButton()} onPress={onRetryCollections} />
				</View>
			) : null}
			<ResultSection title={t().searchPeople()} results={groups.people} onOpen={onOpen} />
			<ResultSection title={t().searchGenres()} results={groups.genres} onOpen={onOpen} />
		</>
	);
}

function BrowseSidebar({
	genres,
	genresFailed,
	onRetryGenres,
	history,
	onPickHistory,
	onClearHistory,
}: {
	genres: ReadonlyArray<{ id: string; name: string }>;
	genresFailed: boolean;
	onRetryGenres: () => void;
	history: readonly string[];
	onPickHistory: (entry: string) => void;
	onClearHistory: () => void;
}) {
	const router = useRouter();
	const [visibleGenreCount, setVisibleGenreCount] = useState(SIDEBAR_CHIP_COUNT);
	const visibleGenres = sidebarWindow(genres, visibleGenreCount);
	return (
		<>
			{history.length > 0 ? (
				<View style={styles.section}>
					<TvText variant="heading">{t().searchRecent()}</TvText>
					<View style={styles.chips}>
						{history.map((entry) => (
							<TvButton key={entry} label={entry} onPress={() => onPickHistory(entry)} />
						))}
						<TvButton label={t().searchClearHistory()} onPress={onClearHistory} />
					</View>
				</View>
			) : null}
			<View style={styles.chips}>
				<TvButton label={t().browseEntry()} onPress={() => router.push("/browse")} />
			</View>
			{browseGenresSectionVisible({ genreCount: genres.length, queryFailed: genresFailed }) ? (
				<View style={styles.section}>
					<TvText variant="heading">{t().searchBrowseGenres()}</TvText>
					<View style={styles.chips}>
						{visibleGenres.map((genre) => (
							<TvButton
								key={genre.id}
								label={genre.name}
								onPress={() => router.push({ pathname: `/genres/${genre.id}`, params: { name: genre.name } })}
							/>
						))}
					</View>
					{visibleGenreCount < genres.length ? (
						<TvButton label={t().searchLoadMore()} onPress={() => setVisibleGenreCount((count) => count + SIDEBAR_CHIP_COUNT)} />
					) : null}
					{genresFailed ? (
						<>
							<TvText variant="caption" color={tvColors.danger}>
								{t().errorGeneric()}
							</TvText>
							<TvButton label={t().retryButton()} onPress={onRetryGenres} />
						</>
					) : null}
				</View>
			) : null}
		</>
	);
}

export default function TvSearchScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const [input, setInput] = useState("");
	const query = useDebouncedValue(input, SEARCH_DEBOUNCE_MS);
	const searchHistory = useSearchHistory();
	const search = useUniversalSearch(query);
	const collectionSearch = useCollectionSearch(query);
	const collectionItems = useMemo(
		() => (collectionSearch.data?.data ?? []).map((collection) => ({ id: collection.id, title: collection.name })),
		[collectionSearch.data?.data],
	);
	const hasQuery = query.trim().length >= MIN_QUERY_LENGTH;
	const genresQuery = useGenres({ enabled: !hasQuery });
	const genreList = useMemo(() => genresQuery.data?.data ?? [], [genresQuery.data?.data]);
	const results = useMemo(() => flattenPages(search.data?.pages), [search.data?.pages]);
	const groups = useMemo(() => groupResults(results), [results]);
	const titleItems = useMemo(() => groups.titles.map((result) => toTitleItem(serverUrl, result)), [groups.titles, serverUrl]);
	const gridItems = useMemo(() => (hasQuery ? titleItems : []), [hasQuery, titleItems]);
	const { add: addToHistory } = searchHistory;
	const openResult = useCallback(
		(result: SearchResult): void => openSearchResult(router, result, () => addToHistory(query)),
		[router, addToHistory, query],
	);
	const openCollection = useCallback(
		(collection: ResultItem): void => {
			addToHistory(query);
			router.push({ pathname: `/collections/${collection.id}`, params: { name: collection.title } });
		},
		[router, addToHistory, query],
	);
	const handleSelect = useCallback(
		(item: TvGridItem) => {
			addToHistory(query);
			router.push(`/details/${item.id}`);
		},
		[router, addToHistory, query],
	);

	const searchFailed = search.isError || (hasQuery && collectionSearch.isError);
	const retrySearch = (): void => {
		detach(search.refetch());
		detach(collectionSearch.refetch());
	};

	const resultsEmpty = (
		<View style={styles.state}>
			<TvText variant="body" style={styles.centered}>
				{emptyMessage({ hasQuery, loading: search.isLoading, failed: searchFailed })}
			</TvText>
			{hasQuery && searchFailed ? <TvButton label={t().retryButton()} primary onPress={retrySearch} /> : null}
		</View>
	);

	const showRetryMore = useRetryAfterFailure(
		search.isFetchingNextPage,
		search.isError && gridItems.length > 0,
		retryResetKeyWithIdentity(serverUrl, activeProfileId, query),
	);
	let resultsFooter: ReactElement | undefined;
	if (showRetryMore) {
		resultsFooter = (
			<View style={styles.footer}>
				<TvText variant="caption">{t().errorGeneric()}</TvText>
				<TvButton label={t().retryButton()} primary onPress={() => retryLoadedPages(search)} />
			</View>
		);
	} else if (search.isFetchingNextPage) {
		resultsFooter = (
			<View style={styles.footer}>
				<TvText variant="caption">{t().loadingGeneric()}</TvText>
			</View>
		);
	}

	return (
		<View style={styles.screen}>
			<ScrollView fadingEdgeLength={tvMetrics.safeX} style={styles.sidebar} contentContainerStyle={styles.sidebarContent}>
				<TvAutoFocus initial>
					<SearchField value={input} onChangeText={setInput} onSubmit={() => addToHistory(input)} />
				</TvAutoFocus>
				{hasQuery ? (
					// Keyed by the query so each section's chip window restarts at the first page for a new query.
					<QuerySidebar
						key={query}
						total={search.data?.pages[0]?.total ?? undefined}
						groups={groups}
						collections={collectionItems}
						collectionsFailed={collectionSearch.isError}
						onRetryCollections={() => detach(collectionSearch.refetch())}
						onOpen={openResult}
						onOpenCollection={openCollection}
					/>
				) : (
					<BrowseSidebar
						genres={genreList}
						genresFailed={genresQuery.isError}
						onRetryGenres={() => detach(genresQuery.refetch())}
						history={searchHistory.history}
						onPickHistory={setInput}
						onClearHistory={searchHistory.clear}
					/>
				)}
			</ScrollView>
			<View style={styles.results}>
				<TvPosterGrid
					items={gridItems}
					columns={RESULT_COLUMNS}
					onSelect={handleSelect}
					onEndReached={() => {
						loadNextPage(search);
					}}
					footer={resultsFooter}
					empty={resultsEmpty}
				/>
			</View>
		</View>
	);
}
