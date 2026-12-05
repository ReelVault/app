import type { SearchResult } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import CloudOff from "lucide-react-native/icons/cloud-off";
import SearchX from "lucide-react-native/icons/search-x";
import X from "lucide-react-native/icons/x";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { MediaCard } from "@/components/browse/media-card";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { Chip, ChipGroup } from "@/components/ui/chip";
import { IconButton } from "@/components/ui/icon-button";
import { QueryState } from "@/components/ui/query-state";
import { Row } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { useGenres } from "@/features/browse/genre-hooks";
import { useServerUrl } from "@/features/browse/hooks";
import { useUniversalSearch } from "@/features/browse/search-hooks";
import { useSearchHistory } from "@/features/search/search-history-store";
import { t } from "@/i18n/messages";
import { resolveAssetUrl } from "@/lib/asset-url";
import { detach } from "@/lib/detach";
import { iconSize, layout, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const DEBOUNCE_MS = 300;

type TitleResult = SearchResult & { type: "movie" | "tv_show" };

function groupSearchResults(results: readonly SearchResult[]) {
	const titles: TitleResult[] = [];
	const people: SearchResult[] = [];
	const collections: SearchResult[] = [];
	const genres: SearchResult[] = [];
	for (const result of results) {
		if (result.type === "movie" || result.type === "tv_show") titles.push({ ...result, type: result.type });
		else if (result.type === "person") people.push(result);
		else if (result.type === "collection") collections.push(result);
		else if (result.type === "genre") genres.push(result);
	}
	return { titles, people, collections, genres };
}

const styles = StyleSheet.create({
	container: {
		paddingTop: spacing.md,
		gap: layout.sectionGap,
	},
	section: {
		gap: spacing.sm,
	},
	posterGrid: {
		rowGap: layout.cardGap,
	},
	posterCell: {
		width: "32%",
	},
	inputGrow: {
		flex: 1,
	},
	loadMore: {
		alignSelf: "center",
	},
});

function ChipSection({
	title,
	results,
	onOpen,
}: {
	title: string;
	results: SearchResult[];
	onOpen: (result: SearchResult) => void;
}): ReactNode {
	if (results.length === 0) return null;
	return (
		<View style={styles.section}>
			<AppText variant="heading">{title}</AppText>
			<ChipGroup>
				{results.map((result) => (
					<Chip key={result.id} label={result.title} detail={result.subtitle} onPress={() => onOpen(result)} />
				))}
			</ChipGroup>
		</View>
	);
}

function TitleResults({
	results,
	serverUrl,
	onOpen,
}: {
	results: TitleResult[];
	serverUrl: string | undefined;
	onOpen: (id: string) => void;
}): ReactNode {
	if (results.length === 0) return null;
	return (
		<View style={styles.section}>
			<AppText variant="heading">{t().searchTitles()}</AppText>
			<Row justify="space-between" wrap style={styles.posterGrid}>
				{results.map((result) => (
					<View key={result.id} style={styles.posterCell}>
						<MediaCard
							item={{
								id: result.id,
								title: result.title,
								type: result.type,
								releaseDate: result.year !== undefined ? String(result.year) : undefined,
								posterUrl: resolveAssetUrl(serverUrl, result.imagePath),
							}}
							onPress={() => onOpen(result.id)}
						/>
					</View>
				))}
			</Row>
		</View>
	);
}

function BrowseGenres({ genreList }: { genreList: Array<{ id: string; name: string }> }): ReactNode {
	const router = useRouter();
	if (genreList.length === 0) return null;
	return (
		<View style={styles.section}>
			<AppText variant="heading">{t().searchBrowseGenres()}</AppText>
			<ChipGroup>
				{genreList.map((genre) => (
					<Chip
						key={genre.id}
						label={genre.name}
						onPress={() => router.push({ pathname: `/genres/${genre.id}`, params: { name: genre.name } })}
					/>
				))}
			</ChipGroup>
		</View>
	);
}

function SearchResultSections({
	results,
	serverUrl,
	hasNextPage,
	isFetchingNextPage,
	fetchNextPage,
	onOpened,
}: {
	results: SearchResult[];
	serverUrl: string | undefined;
	hasNextPage: boolean | undefined;
	isFetchingNextPage: boolean;
	fetchNextPage: () => Promise<unknown>;
	onOpened: () => void;
}): ReactNode {
	const router = useRouter();
	const { titles, people, collections, genres } = groupSearchResults(results);
	const openResult = (result: SearchResult): void => {
		onOpened();
		if (result.type === "person") router.push(`/person/${result.id}`);
		else if (result.type === "collection") router.push(`/collections/${result.id}`);
		else if (result.type === "genre") router.push({ pathname: `/genres/${result.id}`, params: { name: result.title } });
	};
	return (
		<>
			<TitleResults
				results={titles}
				serverUrl={serverUrl}
				onOpen={(id) => {
					onOpened();
					router.push(`/details/${id}`);
				}}
			/>
			<ChipSection title={t().searchPeople()} results={people} onOpen={openResult} />
			<ChipSection title={t().searchCollections()} results={collections} onOpen={openResult} />
			<ChipSection title={t().searchGenres()} results={genres} onOpen={openResult} />
			{hasNextPage ? (
				<AppButton
					label={t().searchLoadMore()}
					variant="ghost"
					loading={isFetchingNextPage}
					onPress={() => detach(fetchNextPage())}
					style={styles.loadMore}
				/>
			) : null}
		</>
	);
}

export default function SearchScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const [input, setInput] = useState("");
	const [debounced, setDebounced] = useState("");
	const { data, isLoading, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useUniversalSearch(debounced);
	const genresQuery = useGenres();
	const genreList = genresQuery.data?.data ?? [];
	const searchHistory = useSearchHistory();

	useEffect(() => {
		const timer = setTimeout(() => setDebounced(input), DEBOUNCE_MS);
		return () => clearTimeout(timer);
	}, [input]);

	const hasQuery = debounced.trim().length >= 2;
	const results = data?.pages.flatMap((page) => page.data) ?? [];
	const total = data?.pages[0]?.total;

	return (
		<Screen scroll>
			<AppBar title={t().searchTitle()} />
			<View style={styles.container}>
				<Row gap="sm" align="center">
					<View style={styles.inputGrow}>
						<AppTextInput
							value={input}
							onChangeText={setInput}
							placeholder={t().searchPlaceholder()}
							autoCapitalize="none"
							autoCorrect={false}
							returnKeyType="search"
							onSubmitEditing={() => searchHistory.add(input)}
							accessibilityLabel={t().searchPlaceholder()}
						/>
					</View>
					{input.length > 0 ? (
						<IconButton label={t().searchClear()} onPress={() => setInput("")}>
							<X size={iconSize.md} color={colors.textPrimary} />
						</IconButton>
					) : null}
				</Row>
				{hasQuery ? (
					<QueryState
						loading={isLoading}
						failed={isError}
						onRetry={() => detach(refetch())}
						empty={total === 0}
						icon={SearchX}
						errorIcon={CloudOff}
						emptyTitle={t().searchNoResults()}
						skeleton={<ActivityIndicator color={colors.accent} />}
					>
						{total !== undefined ? (
							<AppText variant="body" color={colors.textMuted}>
								{t().searchResultsCount(total)}
							</AppText>
						) : null}
						<SearchResultSections
							results={results}
							serverUrl={serverUrl}
							hasNextPage={hasNextPage}
							isFetchingNextPage={isFetchingNextPage}
							fetchNextPage={fetchNextPage}
							onOpened={() => searchHistory.add(debounced)}
						/>
					</QueryState>
				) : (
					<>
						<AppText variant="caption">{t().searchHint()}</AppText>
						{searchHistory.history.length > 0 ? (
							<View style={styles.section}>
								<AppText variant="heading">{t().searchRecent()}</AppText>
								<ChipGroup>
									{searchHistory.history.map((entry) => (
										<Chip key={entry} label={entry} onPress={() => setInput(entry)} />
									))}
									<Chip label={t().searchClearHistory()} onPress={searchHistory.clear} />
								</ChipGroup>
							</View>
						) : null}
						<ChipGroup>
							<Chip label={t().browseEntry()} onPress={() => router.push("/browse")} />
						</ChipGroup>
						<BrowseGenres genreList={genreList} />
					</>
				)}
			</View>
		</Screen>
	);
}
