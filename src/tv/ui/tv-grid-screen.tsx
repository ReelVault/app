import { Image } from "expo-image";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import type { ReactElement } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import { t } from "@/i18n/messages";
import { type MediaCardLike, toCardItem as toMediaCardItem } from "@/lib/media-images";
import { TvButton } from "./tv-button";
import { TvCard } from "./tv-card";
import { TvFocusable } from "./tv-focusable";
import { TvText } from "./tv-text";
import { tvColors, tvMetrics } from "./tv-theme";

export interface TvGridItem {
	id: string;
	title: string;
	subtitle?: string;
	imageUrl?: string;
	progressPercent?: number;
}

type TvGridVariant = "poster" | "tile";

export function metadataGridItem(serverUrl: string | undefined, metadata: MediaCardLike): TvGridItem {
	const card = toMediaCardItem(serverUrl, metadata);
	return {
		id: card.id,
		title: card.title,
		imageUrl: card.posterUrl,
		subtitle: card.releaseDate ? card.releaseDate.slice(0, 4) : undefined,
	};
}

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
const TILE_GAP = 20;
const TILE_ASPECT = 9 / 16;
const FOCUS_BLEED = 12;

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: tvColors.background,
		paddingHorizontal: tvMetrics.safeX,
	},
	heading: {
		gap: 4,
	},
	backRow: {
		flexDirection: "row",
		marginBottom: 12,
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
		paddingVertical: 16,
	},
});

export function TvSortChips<T extends string>({ label, options, value, onChange }: TvSortChipsProps<T>) {
	return (
		<View style={styles.sortRow}>
			<TvText variant="body">{label}</TvText>
			{options.map((option) => (
				<TvButton key={option.value} label={option.label} primary={option.value === value} onPress={() => onChange(option.value)} />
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
}

function toTvCardItem(item: TvGridItem) {
	return {
		id: item.id,
		title: item.title,
		posterUrl: item.imageUrl,
		progressPercent: item.progressPercent,
		subtitle: item.subtitle,
	};
}

function padToColumns<T>(items: readonly T[], columns: number): Array<T | null> {
	const remainder = items.length % columns;
	if (columns <= 1 || remainder === 0) return [...items];
	return [...items, ...Array.from({ length: columns - remainder }, (): null => null)];
}

export function TvPosterGrid<T extends TvGridItem>({
	items,
	onSelect,
	onEndReached,
	header,
	footer,
	empty,
	columns = POSTER_COLUMNS,
}: TvGridListProps<T>) {
	if (items.length === 0) {
		return (
			<View style={styles.list}>
				{header}
				{empty}
				{footer}
			</View>
		);
	}
	return (
		<FlatList
			data={padToColumns(items, columns)}
			numColumns={columns}
			keyExtractor={(item, index) => (item === null ? `pad-${index}` : item.id)}
			columnWrapperStyle={columns > 1 ? styles.posterRow : undefined}
			style={styles.list}
			contentContainerStyle={styles.listContent}
			ListHeaderComponent={header}
			ListFooterComponent={footer}
			ListEmptyComponent={empty}
			onEndReached={onEndReached}
			onEndReachedThreshold={0.5}
			renderItem={({ item }) =>
				item === null ? (
					<View style={[styles.posterCell, { width: tvMetrics.posterWidth }]} />
				) : (
					<View style={styles.posterCell}>
						<TvCard item={toTvCardItem(item)} onPress={() => onSelect(item)} />
					</View>
				)
			}
		/>
	);
}

function TvTile({ item, width, onPress }: { item: TvGridItem; width: number; onPress: () => void }) {
	const height = Math.round(width * TILE_ASPECT);
	const hasImage = item.imageUrl !== undefined;
	return (
		<TvFocusable onPress={onPress} accessibilityLabel={item.title}>
			<View style={[styles.tile, { width, height }]}>
				{item.imageUrl !== undefined ? (
					<Image source={{ uri: item.imageUrl }} style={styles.fill} contentFit="cover" transition={150} />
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
}

function TvTileGrid<T extends TvGridItem>({
	items,
	onSelect,
	onEndReached,
	header,
	footer,
	empty,
	columns = TILE_COLUMNS,
}: TvGridListProps<T>) {
	const { width } = useWindowDimensions();
	const available = width - tvMetrics.safeX * 2;
	const tileWidth = Math.floor((available - TILE_GAP * (columns - 1)) / columns);
	if (items.length === 0) {
		return (
			<View style={styles.list}>
				{header}
				{empty}
				{footer}
			</View>
		);
	}
	return (
		<FlatList
			data={items}
			numColumns={columns}
			keyExtractor={(item) => item.id}
			columnWrapperStyle={columns > 1 ? styles.tileRow : undefined}
			style={styles.list}
			contentContainerStyle={styles.listContent}
			ListHeaderComponent={header}
			ListFooterComponent={footer}
			ListEmptyComponent={empty}
			onEndReached={onEndReached}
			onEndReachedThreshold={0.5}
			renderItem={({ item }) => (
				<View style={styles.tileCell}>
					<TvTile item={item} width={tileWidth} onPress={() => onSelect(item)} />
				</View>
			)}
		/>
	);
}

export interface TvGridScreenProps<T extends TvGridItem> {
	title: string;
	subtitle?: string;
	variant?: TvGridVariant;
	columns?: number;
	items: readonly T[];
	onSelect: (item: T) => void;
	header?: ReactElement;
	loading?: boolean;
	failed?: boolean;
	onRetry?: () => void;
	emptyMessage: string;
	loadingMore?: boolean;
	onEndReached?: () => void;
	onBack?: () => void;
	withRail?: boolean;
}

export function TvGridScreen<T extends TvGridItem>({
	title,
	subtitle,
	variant = "poster",
	columns,
	items,
	onSelect,
	header,
	loading = false,
	failed = false,
	onRetry,
	emptyMessage,
	loadingMore = false,
	onEndReached,
	onBack,
	withRail = false,
}: TvGridScreenProps<T>) {
	let stateMessage = emptyMessage;
	if (failed) stateMessage = t().errorGeneric();
	if (loading) stateMessage = t().loadingGeneric();
	const empty = (
		<View style={styles.state}>
			<TvText variant="body" style={styles.stateText}>
				{stateMessage}
			</TvText>
			{failed && !loading && onRetry !== undefined ? <TvButton label={t().retryButton()} primary onPress={onRetry} /> : null}
		</View>
	);
	const footer = loadingMore ? (
		<View style={styles.footer}>
			<TvText variant="caption">{t().loadingGeneric()}</TvText>
		</View>
	) : undefined;
	const grid = { items, onSelect, onEndReached, header, footer, empty, columns };
	return (
		<View
			style={[
				styles.screen,
				{
					paddingHorizontal: withRail ? tvMetrics.contentX : tvMetrics.safeX,
					paddingTop: onBack !== undefined ? tvMetrics.safeTop + 12 : tvMetrics.safeTop,
				},
			]}
		>
			{onBack !== undefined ? (
				<View style={styles.backRow}>
					<TvButton label={t().goBack()} icon={ArrowLeft} onPress={onBack} />
				</View>
			) : null}
			<View style={styles.heading}>
				<TvText variant="title">{title}</TvText>
				{subtitle !== undefined ? <TvText variant="body">{subtitle}</TvText> : null}
			</View>
			<View style={styles.body}>{variant === "tile" ? <TvTileGrid {...grid} /> : <TvPosterGrid {...grid} />}</View>
		</View>
	);
}
