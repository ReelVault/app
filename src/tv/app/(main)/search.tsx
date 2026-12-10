import type { SearchResult } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { useGenres } from "@/features/browse/genre-hooks";
import { useServerUrl } from "@/features/browse/hooks";
import { useUniversalSearch } from "@/features/browse/search-hooks";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { detach } from "@/lib/detach";
import { fontFamily } from "@/lib/fonts";
import { TvButton } from "@/tv/ui/tv-button";
import type { TvGridItem } from "@/tv/ui/tv-grid-item";
import { TvPosterGrid } from "@/tv/ui/tv-grid-screen";
import { TvText } from "@/tv/ui/tv-text";
import { tvColors, tvFont, tvMetrics } from "@/tv/ui/tv-theme";

const DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 2;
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

interface SearchFieldProps {
	value: string;
	onChangeText: (value: string) => void;
}

function SearchField({ value, onChangeText }: SearchFieldProps) {
	const [focused, setFocused] = useState(false);
	return (
		<TextInput
			value={value}
			onChangeText={onChangeText}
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

function groupResults(results: readonly SearchResult[]) {
	return {
		titles: results.filter((result) => result.type === "movie" || result.type === "tv_show"),
		people: results.filter((result) => result.type === "person"),
		collections: results.filter((result) => result.type === "collection"),
		genres: results.filter((result) => result.type === "genre"),
	};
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
	groups: ReturnType<typeof groupResults>;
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

function openSearchResult(router: ReturnType<typeof useRouter>, result: SearchResult): void {
	if (result.type === "person") router.push(`/person/${result.id}`);
	else if (result.type === "collection") router.push(`/collections/${result.id}`);
	else if (result.type === "genre") router.push({ pathname: `/genres/${result.id}`, params: { name: result.title } });
}

function useDebouncedValue(value: string, delayMs: number): string {
	const [debounced, setDebounced] = useState(value);
	useEffect(() => {
		const timer = setTimeout(() => setDebounced(value), delayMs);
		return () => clearTimeout(timer);
	}, [value, delayMs]);
	return debounced;
}

export default function TvSearchScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const [input, setInput] = useState("");
	const debounced = useDebouncedValue(input, DEBOUNCE_MS);
	const search = useUniversalSearch(debounced);
	const genresQuery = useGenres();
	const genreList = genresQuery.data?.data ?? [];
	const hasQuery = debounced.trim().length >= MIN_QUERY_LENGTH;
	const results = search.data?.pages.flatMap((page) => page.data) ?? [];
	const groups = groupResults(results);
	const titleItems = groups.titles.map((result) => toTitleItem(serverUrl, result));
	const openResult = (result: SearchResult): void => openSearchResult(router, result);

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
				<SearchField value={input} onChangeText={setInput} />
				{hasQuery ? (
					<QuerySidebar total={search.data?.pages[0]?.total} groups={groups} onOpen={openResult} />
				) : (
					<BrowseSidebar genres={genreList} />
				)}
			</ScrollView>
			<View style={styles.results}>
				<TvPosterGrid
					items={hasQuery ? titleItems : []}
					columns={RESULT_COLUMNS}
					onSelect={(item) => router.push(`/details/${item.id}`)}
					onEndReached={() => {
						if (search.hasNextPage && !search.isFetchingNextPage) detach(search.fetchNextPage());
					}}
					footer={resultsFooter}
					empty={resultsEmpty}
				/>
			</View>
		</View>
	);
}
