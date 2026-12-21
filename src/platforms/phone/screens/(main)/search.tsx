import type { SearchResult } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import CloudOff from "lucide-react-native/icons/cloud-off";
import SearchX from "lucide-react-native/icons/search-x";
import X from "lucide-react-native/icons/x";
import { type ReactNode, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useGenres } from "@/common/features/browse/genre-hooks";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, retryLoadedPages } from "@/common/features/browse/infinite-list";
import {
	browseGenresSectionVisible,
	groupResults,
	MIN_QUERY_LENGTH,
	openSearchResult,
	SEARCH_DEBOUNCE_MS,
	type TitleSearchResult,
	useCollectionSearch,
	useUniversalSearch,
} from "@/common/features/browse/search-hooks";
import { useSearchHistory } from "@/common/features/search/search-history-store";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { useDebouncedValue } from "@/common/lib/use-debounced-value";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { MediaCard } from "@/platforms/phone/ui/browse/media-card";
import { Chip, ChipGroup } from "@/platforms/phone/ui/chip";
import { IconButton } from "@/platforms/phone/ui/icon-button";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { Screen } from "@/platforms/phone/ui/screen";
import { iconSize, layout, spacing } from "@/platforms/phone/ui/tokens";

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

interface ChipItem {
	id: string;
	title: string;
	subtitle?: string | undefined;
}

function ChipSection<T extends ChipItem>({
	title,
	results,
	onOpen,
}: {
	title: string;
	results: readonly T[];
	onOpen: (result: T) => void;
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
	results: TitleSearchResult[];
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

function BrowseGenres({
	genreList,
	genresFailed,
	onRetryGenres,
}: {
	genreList: Array<{ id: string; name: string }>;
	genresFailed: boolean;
	onRetryGenres: () => void;
}): ReactNode {
	const router = useRouter();
	if (!browseGenresSectionVisible({ genreCount: genreList.length, queryFailed: genresFailed })) return null;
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
			{genresFailed ? (
				<>
					<AppText variant="error">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={onRetryGenres} style={styles.loadMore} />
				</>
			) : null}
		</View>
	);
}

function SearchResultSections({
	results,
	collections,
	collectionsFailed,
	onRetryCollections,
	serverUrl,
	hasNextPage,
	isFetchingNextPage,
	isError,
	fetchNextPage,
	refetch,
	onOpened,
}: {
	results: SearchResult[];
	collections: readonly ChipItem[];
	collectionsFailed: boolean;
	onRetryCollections: () => void;
	serverUrl: string | undefined;
	hasNextPage: boolean | undefined;
	isFetchingNextPage: boolean;
	isError: boolean;
	fetchNextPage: () => Promise<unknown>;
	refetch: () => Promise<unknown>;
	onOpened: () => void;
}): ReactNode {
	const router = useRouter();
	const { titles, people, genres } = groupResults(results);
	const openResult = (result: SearchResult): void => openSearchResult(router, result, onOpened);
	const staleError = staleErrorVisible({ queryFailed: isError, hasData: results.length > 0 }) && !isFetchingNextPage;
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
			{isError && results.length === 0 ? (
				<View style={styles.section}>
					<AppText variant="error">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(refetch())} style={styles.loadMore} />
				</View>
			) : null}
			<ChipSection
				title={t().searchCollections()}
				results={collections}
				onOpen={(collection) => {
					onOpened();
					router.push({ pathname: `/collections/${collection.id}`, params: { name: collection.title } });
				}}
			/>
			{collectionsFailed ? (
				<View style={styles.section}>
					<AppText variant="error">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={onRetryCollections} style={styles.loadMore} />
				</View>
			) : null}
			<ChipSection title={t().searchPeople()} results={people} onOpen={openResult} />
			<ChipSection title={t().searchGenres()} results={genres} onOpen={openResult} />
			{staleError ? (
				<View style={styles.section}>
					<AppText variant="error">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={() => retryLoadedPages({ refetch })} style={styles.loadMore} />
				</View>
			) : null}
			{!staleError && hasNextPage ? (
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
	const debounced = useDebouncedValue(input, SEARCH_DEBOUNCE_MS);
	const { data, isLoading, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useUniversalSearch(debounced);
	const collectionSearch = useCollectionSearch(debounced);
	const collectionItems = (collectionSearch.data?.data ?? []).map((collection) => ({ id: collection.id, title: collection.name }));
	const retrySearch = (): void => {
		detach(refetch());
		detach(collectionSearch.refetch());
	};
	const [genresEnabled, setGenresEnabled] = useState(false);
	useEffect(() => {
		const frame = requestAnimationFrame(() => setGenresEnabled(true));
		return () => cancelAnimationFrame(frame);
	}, []);
	const genresQuery = useGenres({ enabled: genresEnabled });
	const genreList = genresQuery.data?.data ?? [];
	const searchHistory = useSearchHistory();

	const hasQuery = debounced.trim().length >= MIN_QUERY_LENGTH;
	const results = flattenPages(data?.pages);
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
						failed={(isError || collectionSearch.isError) && results.length === 0 && collectionItems.length === 0}
						onRetry={retrySearch}
						retryResetKey={debounced.trim()}
						empty={total === 0 && collectionItems.length === 0 && !collectionSearch.isError}
						icon={SearchX}
						errorIcon={CloudOff}
						emptyTitle={t().searchNoResults()}
						skeleton={<ActivityIndicator color={colors.accent} />}
					>
						{total !== undefined && total !== null ? (
							<AppText variant="body" color={colors.textMuted}>
								{t().searchResultsCount(total)}
							</AppText>
						) : null}
						<SearchResultSections
							results={results}
							collections={collectionItems}
							collectionsFailed={collectionSearch.isError}
							onRetryCollections={() => detach(collectionSearch.refetch())}
							serverUrl={serverUrl}
							hasNextPage={hasNextPage}
							isFetchingNextPage={isFetchingNextPage}
							isError={isError}
							fetchNextPage={fetchNextPage}
							refetch={refetch}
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
						<BrowseGenres genreList={genreList} genresFailed={genresQuery.isError} onRetryGenres={() => detach(genresQuery.refetch())} />
					</>
				)}
			</View>
		</Screen>
	);
}
