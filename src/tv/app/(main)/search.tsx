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
import { type TvGridItem, TvPosterGrid } from "@/tv/ui/tv-grid-screen";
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

export default function TvSearchScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const [input, setInput] = useState("");
	const [debounced, setDebounced] = useState("");
	const search = useUniversalSearch(debounced);
	const genresQuery = useGenres();
	const genreList = genresQuery.data?.data ?? [];

	useEffect(() => {
		const timer = setTimeout(() => setDebounced(input), DEBOUNCE_MS);
		return () => clearTimeout(timer);
	}, [input]);

	const hasQuery = debounced.trim().length >= MIN_QUERY_LENGTH;
	const results = search.data?.pages.flatMap((page) => page.data) ?? [];
	const total = search.data?.pages[0]?.total;
	const { titles, people, collections, genres } = groupResults(results);
	const titleItems: TvGridItem[] = titles.map((result) => ({
		id: result.id,
		title: result.title,
		subtitle: result.year !== undefined ? String(result.year) : undefined,
		imageUrl: resolveAssetUrl(serverUrl, result.imagePath),
	}));

	const openResult = (result: SearchResult): void => {
		if (result.type === "person") router.push(`/person/${result.id}`);
		else if (result.type === "collection") router.push(`/collections/${result.id}`);
		else if (result.type === "genre") router.push({ pathname: `/genres/${result.id}`, params: { name: result.title } });
	};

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
					<>
						{total !== undefined ? <TvText variant="body">{t().searchResultsCount(total)}</TvText> : null}
						{people.length > 0 ? (
							<View style={styles.section}>
								<TvText variant="heading">{t().searchPeople()}</TvText>
								<View style={styles.chips}>
									{people.map((result) => (
										<TvButton key={result.id} label={result.title} onPress={() => openResult(result)} />
									))}
								</View>
							</View>
						) : null}
						{collections.length > 0 ? (
							<View style={styles.section}>
								<TvText variant="heading">{t().searchCollections()}</TvText>
								<View style={styles.chips}>
									{collections.map((result) => (
										<TvButton key={result.id} label={result.title} onPress={() => openResult(result)} />
									))}
								</View>
							</View>
						) : null}
						{genres.length > 0 ? (
							<View style={styles.section}>
								<TvText variant="heading">{t().searchGenres()}</TvText>
								<View style={styles.chips}>
									{genres.map((result) => (
										<TvButton key={result.id} label={result.title} onPress={() => openResult(result)} />
									))}
								</View>
							</View>
						) : null}
					</>
				) : (
					<>
						<View style={styles.chips}>
							<TvButton label={t().browseEntry()} onPress={() => router.push("/browse")} />
						</View>
						{genreList.length > 0 ? (
							<View style={styles.section}>
								<TvText variant="heading">{t().searchBrowseGenres()}</TvText>
								<View style={styles.chips}>
									{genreList.map((genre) => (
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
