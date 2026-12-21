import { Image } from "expo-image";
import { memo, type ReactElement, type ReactNode, useCallback, useMemo } from "react";
import { FlatList, type ListRenderItem, StyleSheet, useWindowDimensions, View } from "react-native";

import { useServerUrl } from "@/common/features/browse/hooks";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/common/ui/query-retry";

import { tvColors, tvMetrics, tvSize } from "./tokens";
import { TvButton } from "./tv-button";
import { TvCard } from "./tv-card";
import { resolveTvEmptyAction } from "./tv-empty-action";
import { TvAutoFocus } from "./tv-focus-region";
import { TvFocusable } from "./tv-focusable";
import { firstEnabledIndex, type TvGridItem } from "./tv-grid-item";
import { TvText } from "./tv-text";

type TvGridVariant = "poster" | "tile";

interface TvSortOption<T extends string> {
	value: T;
	label: string;
}

export interface TvSortChipsProps<T extends string> {
	label: string;
	options: ReadonlyArray<TvSortOption<T>>;
	value: T;
	onChange: (value: T) => void;
}

const POSTER_COLUMNS = 6;
const TILE_COLUMNS = 4;
const TILE_GAP = tvSize(20);
const TILE_ASPECT = 9 / 16;
const FOCUS_BLEED = tvSize(12);

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: tvColors.background,
		paddingLeft: tvMetrics.contentX,
		paddingRight: tvMetrics.safeX,
		paddingTop: tvMetrics.safeTop,
	},
	titleRow: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 16,
	},
	heading: {
		flexShrink: 1,
		gap: 4,
	},
	sortRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		alignItems: "center",
		gap: 12,
		paddingBottom: 12,
	},
	body: {
		flex: 1,
		marginTop: 16,
	},
	list: {
		flex: 1,
		marginHorizontal: -FOCUS_BLEED,
	},
	listContent: {
		paddingHorizontal: FOCUS_BLEED,
		paddingTop: FOCUS_BLEED,
		paddingBottom: tvMetrics.safeBottom * 2,
	},
	posterRow: {
		justifyContent: "space-between",
	},
	posterCell: {
		marginBottom: tvMetrics.rowGap,
	},
	tileRow: {
		gap: TILE_GAP,
	},
	tileCell: {
		marginBottom: TILE_GAP,
	},
	tile: {
		overflow: "hidden",
		borderRadius: tvMetrics.radius,
		backgroundColor: tvColors.surfaceElevated,
	},
	tileOverlay: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		paddingHorizontal: 12,
		paddingVertical: 8,
		backgroundColor: "rgba(6,6,6,0.72)",
	},
	fill: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
	},
	tileCentered: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 16,
	},
	state: {
		alignItems: "center",
		gap: 16,
		paddingTop: 48,
	},
	stateText: {
		textAlign: "center",
	},
	footer: {
		alignItems: "center",
		gap: 12,
		paddingVertical: 16,
	},
});

export function TvSortChips<T extends string>({ label, options, value, onChange }: TvSortChipsProps<T>) {
	return (
		<View style={styles.sortRow}>
			<TvText variant="body">{label}</TvText>
			{options.map((option) => (
				<TvButton
					key={option.value}
					label={option.label}
					primary={option.value === value}
					accessibilityState={{ selected: option.value === value }}
					onPress={() => onChange(option.value)}
				/>
			))}
		</View>
	);
}

interface TvGridListProps<T extends TvGridItem> {
	items: readonly T[];
	onSelect: (item: T) => void;
	onEndReached?: () => void;
	header?: ReactElement;
	footer?: ReactElement;
	empty?: ReactElement;
	columns?: number;
	focusFirstItem?: boolean;
}

function toTvCardItem(item: TvGridItem) {
	return {
		id: item.id,
		title: item.title,
		posterUrl: item.imageUrl,
		progressPercent: item.progressPercent,
		subtitle: item.subtitle,
		newContent: item.newContent,
		disabled: item.disabled,
	};
}

interface TvPosterCellProps {
	item: TvGridItem;
	onSelect(this: void, item: TvGridItem): void;
}

const TvPosterCell = memo(function TvPosterCell({ item, onSelect }: TvPosterCellProps) {
	const handlePress = useCallback(() => onSelect(item), [item, onSelect]);
	return (
		<View style={styles.posterCell}>
			<TvCard item={toTvCardItem(item)} onPress={handlePress} />
		</View>
	);
});

function padToColumns<T>(items: readonly T[], columns: number): ReadonlyArray<T | null> {
	const remainder = items.length % columns;
	if (columns <= 1 || remainder === 0) return items;
	return [...items, ...Array.from({ length: columns - remainder }, (): null => null)];
}

function posterKeyExtractor(item: TvGridItem | null, index: number): string {
	return item === null ? `pad-${index}` : item.id;
}

export function TvPosterGrid<T extends TvGridItem>({
	items,
	onSelect,
	onEndReached,
	header,
	footer,
	empty,
	columns = POSTER_COLUMNS,
	focusFirstItem = true,
}: TvGridListProps<T>) {
	const paddedItems = useMemo(() => padToColumns(items, columns), [items, columns]);
	const firstEnabled = useMemo(() => firstEnabledIndex(items), [items]);
	const renderItem = useCallback<ListRenderItem<T | null>>(
		({ item, index }) => {
			if (item === null) return <View style={[styles.posterCell, { width: tvMetrics.posterWidth }]} />;
			const cell = <TvPosterCell item={item} onSelect={onSelect} />;
			return index === firstEnabled && focusFirstItem ? <TvAutoFocus initial>{cell}</TvAutoFocus> : cell;
		},
		[onSelect, focusFirstItem, firstEnabled],
	);
	return (
		<FlatList
			removeClippedSubviews={false}
			data={paddedItems}
			numColumns={columns}
			keyExtractor={posterKeyExtractor}
			initialNumToRender={columns * 2}
			maxToRenderPerBatch={columns * 2}
			windowSize={3}
			updateCellsBatchingPeriod={50}
			columnWrapperStyle={columns > 1 ? styles.posterRow : undefined}
			style={styles.list}
			contentContainerStyle={styles.listContent}
			ListHeaderComponent={header}
			ListFooterComponent={footer}
			ListEmptyComponent={empty}
			onEndReached={onEndReached}
			onEndReachedThreshold={0.5}
			renderItem={renderItem}
		/>
	);
}

interface TvTileProps {
	item: TvGridItem;
	width: number;
	onPress: () => void;
}

const TvTile = memo(function TvTile({ item, width, onPress }: TvTileProps) {
	const height = Math.round(width * TILE_ASPECT);
	const hasImage = item.imageUrl !== undefined;
	return (
		<TvFocusable onPress={onPress} disabled={item.disabled} accessibilityLabel={item.title}>
			<View style={[styles.tile, { width, height }]}>
				{item.imageUrl !== undefined ? (
					<Image
						source={{ uri: item.imageUrl }}
						style={styles.fill}
						contentFit="cover"
						transition={{ duration: 150, skipOnCacheHit: "all" }}
						recyclingKey={item.id}
						cachePolicy="memory-disk"
						allowDownscaling
					/>
				) : null}
				{hasImage ? (
					<View style={styles.tileOverlay}>
						<TvText variant="label" numberOfLines={1}>
							{item.title}
						</TvText>
						{item.subtitle !== undefined ? (
							<TvText variant="caption" numberOfLines={1}>
								{item.subtitle}
							</TvText>
						) : null}
					</View>
				) : (
					<View style={styles.tileCentered}>
						<TvText variant="heading" numberOfLines={2} style={styles.stateText}>
							{item.title}
						</TvText>
						{item.subtitle !== undefined ? (
							<TvText variant="caption" numberOfLines={1}>
								{item.subtitle}
							</TvText>
						) : null}
					</View>
				)}
			</View>
		</TvFocusable>
	);
});

interface TvTileCellProps {
	item: TvGridItem;
	width: number;
	onSelect(this: void, item: TvGridItem): void;
}

const TvTileCell = memo(function TvTileCell({ item, width, onSelect }: TvTileCellProps) {
	const handlePress = useCallback(() => onSelect(item), [item, onSelect]);
	return (
		<View style={styles.tileCell}>
			<TvTile item={item} width={width} onPress={handlePress} />
		</View>
	);
});

function TvTileGrid<T extends TvGridItem>({
	items,
	onSelect,
	onEndReached,
	header,
	footer,
	empty,
	columns = TILE_COLUMNS,
	focusFirstItem = true,
}: TvGridListProps<T>) {
	const { width } = useWindowDimensions();
	const available = width - tvMetrics.contentX - tvMetrics.safeX;
	const tileWidth = Math.floor((available - TILE_GAP * (columns - 1)) / columns);
	const firstEnabled = useMemo(() => firstEnabledIndex(items), [items]);
	const renderItem = useCallback<ListRenderItem<T>>(
		({ item, index }) => {
			const cell = <TvTileCell item={item} width={tileWidth} onSelect={onSelect} />;
			return index === firstEnabled && focusFirstItem ? <TvAutoFocus initial>{cell}</TvAutoFocus> : cell;
		},
		[tileWidth, onSelect, focusFirstItem, firstEnabled],
	);
	return (
		<FlatList
			removeClippedSubviews={false}
			data={items}
			numColumns={columns}
			keyExtractor={(item) => item.id}
			initialNumToRender={columns}
			maxToRenderPerBatch={columns}
			windowSize={3}
			updateCellsBatchingPeriod={50}
			columnWrapperStyle={columns > 1 ? styles.tileRow : undefined}
			style={styles.list}
			contentContainerStyle={styles.listContent}
			ListHeaderComponent={header}
			ListFooterComponent={footer}
			ListEmptyComponent={empty}
			onEndReached={onEndReached}
			onEndReachedThreshold={0.5}
			renderItem={renderItem}
		/>
	);
}

export interface TvGridScreenProps<T extends TvGridItem> {
	title: string;
	subtitle?: string;
	/** An action for the whole list, drawn at the right end of the title line. */
	titleAction?: ReactNode;
	/** Off for screens whose first stop is something in the header, such as a search field. */
	focusFirstItem?: boolean;
	variant?: TvGridVariant;
	columns?: number;
	items: readonly T[];
	onSelect: (item: T) => void;
	header?: ReactElement;
	loading?: boolean;
	failed?: boolean;
	onRetry?: () => void;
	/** Identity of the list query: when it changes, a latched retry from the previous query drops. */
	retryResetKey?: string;
	emptyMessage: string;
	/** A way out of an empty list: D-pad focus needs somewhere to sit. */
	emptyAction?: { label: string; onPress: () => void };
	loadingMore?: boolean;
	onEndReached?: () => void;
	/** A failed later page while earlier rows stay on screen: offer a retry in the footer. */
	moreFailed?: boolean;
	onRetryMore?: () => void;
}

export function TvGridScreen<T extends TvGridItem>({
	title,
	subtitle,
	titleAction,
	focusFirstItem = true,
	variant = "poster",
	columns,
	items,
	onSelect,
	header,
	loading = false,
	failed = false,
	onRetry,
	retryResetKey,
	emptyMessage,
	emptyAction,
	loadingMore = false,
	onEndReached,
	moreFailed = false,
	onRetryMore,
}: TvGridScreenProps<T>) {
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const resetKey = retryResetKeyWithIdentity(serverUrl, activeProfileId, retryResetKey);
	const showRetry = useRetryAfterFailure(loading, failed, resetKey);
	const showRetryMore = useRetryAfterFailure(loadingMore, moreFailed, resetKey);
	const resolvedEmptyAction = resolveTvEmptyAction(emptyAction, onRetry, t().retryButton());
	let stateMessage = emptyMessage;
	if (failed) stateMessage = t().errorGeneric();
	if (loading) stateMessage = t().loadingGeneric();
	const empty = (
		<View style={styles.state}>
			<TvText variant="body" style={styles.stateText}>
				{stateMessage}
			</TvText>
			{showRetry && onRetry !== undefined ? <TvButton label={t().retryButton()} primary onPress={onRetry} /> : null}
			{!(failed || loading) && resolvedEmptyAction !== undefined ? (
				<TvButton label={resolvedEmptyAction.label} onPress={resolvedEmptyAction.onPress} />
			) : null}
		</View>
	);
	let footer: ReactElement | undefined;
	if (showRetryMore && onRetryMore !== undefined) {
		footer = (
			<View style={styles.footer}>
				<TvText variant="caption">{t().errorGeneric()}</TvText>
				<TvButton label={t().retryButton()} primary onPress={onRetryMore} />
			</View>
		);
	} else if (loadingMore) {
		footer = (
			<View style={styles.footer}>
				<TvText variant="caption">{t().loadingGeneric()}</TvText>
			</View>
		);
	}
	const grid = { items, onSelect, onEndReached, header, footer, empty, columns, focusFirstItem };
	return (
		<View style={styles.screen}>
			<View style={styles.titleRow}>
				<View style={styles.heading}>
					<TvText variant="title" accessibilityRole="header">
						{title}
					</TvText>
					{subtitle !== undefined ? <TvText variant="body">{subtitle}</TvText> : null}
				</View>
				{titleAction}
			</View>
			<View style={styles.body}>{variant === "tile" ? <TvTileGrid {...grid} /> : <TvPosterGrid {...grid} />}</View>
		</View>
	);
}
