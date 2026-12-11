import type { SearchResult } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useGenres } from "@/common/features/browse/genre-hooks";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage } from "@/common/features/browse/infinite-list";
import {
	groupResults,
	MIN_QUERY_LENGTH,
	openSearchResult,
	SEARCH_DEBOUNCE_MS,
	type SearchResultGroups,
	useUniversalSearch,
} from "@/common/features/browse/search-hooks";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { detach } from "@/common/lib/detach";
import { fontFamily } from "@/common/lib/fonts";
import { useDebouncedCallback } from "@/common/lib/use-debounced-callback";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import type { TvGridItem } from "@/platforms/tv/ui/tv-grid-item";
import { TvPosterGrid } from "@/platforms/tv/ui/tv-grid-screen";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { tvColors, tvFont, tvMetrics } from "@/platforms/tv/ui/tv-theme";

const SIDEBAR_WIDTH = 280;
const RESULT_COLUMNS = 4;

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
		width: SIDEBAR_WIDTH,
		flexGrow: 0,
		flexShrink: 0,
	},
	sidebarContent: {
		gap: 20,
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
		paddingVertical: 16,
	},
});

function SearchField({ onQueryChange }: { onQueryChange: (value: string) => void }) {
	const [input, setInput] = useState("");
	const [focused, setFocused] = useState(false);
	const onDebouncedQuery = useDebouncedCallback(onQueryChange, SEARCH_DEBOUNCE_MS);
	const handleChange = (value: string): void => {
		setInput(value);
		onDebouncedQuery(value);
	};
	return (
		<TextInput
			value={input}
			onChangeText={handleChange}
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

function ResultSection({
	title,
	results,
	onOpen,
}: {
	title: string;
	results: readonly SearchResult[];
	onOpen: (result: SearchResult) => void;
}) {
	if (results.length === 0) return null;
	return (
		<View style={styles.section}>
			<TvText variant="heading">{title}</TvText>
			<View style={styles.chips}>
				{results.map((result) => (
					<TvButton key={result.id} label={result.title} onPress={() => onOpen(result)} />
				))}
			</View>
		</View>
	);
}

function QuerySidebar({
	total,
	groups,
	onOpen,
}: {
	total: number | undefined;
	groups: SearchResultGroups;
	onOpen: (result: SearchResult) => void;
}) {
	return (
		<>
			{total !== undefined ? <TvText variant="body">{t().searchResultsCount(total)}</TvText> : null}
			<ResultSection title={t().searchPeople()} results={groups.people} onOpen={onOpen} />
			<ResultSection title={t().searchCollections()} results={groups.collections} onOpen={onOpen} />
			<ResultSection title={t().searchGenres()} results={groups.genres} onOpen={onOpen} />
		</>
	);
}

function BrowseSidebar({ genres }: { genres: ReadonlyArray<{ id: string; name: string }> }) {
	const router = useRouter();
	return (
		<>
			<View style={styles.chips}>
				<TvButton label={t().browseEntry()} onPress={() => router.push("/browse")} />
			</View>
			{genres.length > 0 ? (
				<View style={styles.section}>
					<TvText variant="heading">{t().searchBrowseGenres()}</TvText>
					<View style={styles.chips}>
						{genres.map((genre) => (
							<TvButton
								key={genre.id}
								label={genre.name}
								onPress={() => router.push({ pathname: `/genres/${genre.id}`, params: { name: genre.name } })}
							/>
						))}
					</View>
				</View>
			) : null}
		</>
	);
}

export default function TvSearchScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const [query, setQuery] = useState("");
	const search = useUniversalSearch(query);
	const genresQuery = useGenres();
	const genreList = useMemo(() => genresQuery.data?.data ?? [], [genresQuery.data?.data]);
	const hasQuery = query.trim().length >= MIN_QUERY_LENGTH;
	const results = useMemo(() => flattenPages(search.data?.pages), [search.data?.pages]);
	const groups = useMemo(() => groupResults(results), [results]);
	const titleItems = useMemo(() => groups.titles.map((result) => toTitleItem(serverUrl, result)), [groups.titles, serverUrl]);
	const gridItems = useMemo(() => (hasQuery ? titleItems : []), [hasQuery, titleItems]);
	const openResult = useCallback((result: SearchResult): void => openSearchResult(router, result), [router]);
	const handleSelect = useCallback((item: TvGridItem) => router.push(`/details/${item.id}`), [router]);

	const resultsEmpty = (
		<View style={styles.state}>
			<TvText variant="body" style={styles.centered}>
				{emptyMessage({ hasQuery, loading: search.isLoading, failed: search.isError })}
			</TvText>
			{hasQuery && search.isError ? <TvButton label={t().retryButton()} primary onPress={() => detach(search.refetch())} /> : null}
		</View>
	);

	const resultsFooter = search.isFetchingNextPage ? (
		<View style={styles.footer}>
			<TvText variant="caption">{t().loadingGeneric()}</TvText>
		</View>
	) : undefined;

	return (
		<View style={styles.screen}>
			<ScrollView style={styles.sidebar} contentContainerStyle={styles.sidebarContent}>
				<SearchField onQueryChange={setQuery} />
				{hasQuery ? (
					<QuerySidebar total={search.data?.pages[0]?.total} groups={groups} onOpen={openResult} />
				) : (
					<BrowseSidebar genres={genreList} />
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
