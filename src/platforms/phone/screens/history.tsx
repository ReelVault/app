import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import History from "lucide-react-native/icons/history";
import { type ReactElement, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { useClearWatchedHistory, useWatchedHistory } from "@/common/features/settings/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { formatShortDate } from "@/common/lib/format";
import { resolveImageUrl } from "@/common/lib/media-images";
import { useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { ConfirmDialog } from "@/platforms/phone/ui/confirm-dialog";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Screen } from "@/platforms/phone/ui/screen";
import { ScreenHeader } from "@/platforms/phone/ui/screen-header";
import { radius, spacing } from "@/platforms/phone/ui/tokens";

const THUMB_WIDTH = 96;

const styles = StyleSheet.create({
	row: {
		...rowStyle({ gap: "md", align: "center" }),
		paddingVertical: spacing.sm,
		minHeight: 68,
	},
	thumb: {
		width: THUMB_WIDTH,
		aspectRatio: 16 / 9,
		borderRadius: radius.sm,
		overflow: "hidden",
	},
	rowBody: {
		flex: 1,
		gap: spacing.xs,
	},
	date: {
		textAlign: "right",
	},
	footer: {
		paddingVertical: spacing.lg,
	},
});

export default function HistoryScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const { name } = useLocalSearchParams<{ name?: string }>();
	const query = useWatchedHistory();
	const clearHistory = useClearWatchedHistory();
	const [clearVisible, setClearVisible] = useState(false);
	const items = flattenPages(query.data?.pages);
	const title = typeof name === "string" && name.length > 0 ? name : t().settingsHistory();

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
			<ScreenHeader title={title} onBack={() => router.back()}>
				<AppButton label={t().historyClear()} variant="ghost" onPress={() => setClearVisible(true)} />
			</ScreenHeader>
			<QueryState
				loading={query.isLoading}
				failed={query.isError && items.length === 0}
				onRetry={() => detach(query.refetch())}
				empty={items.length === 0}
				icon={History}
				emptyTitle={t().historyEmpty()}
			>
				<FlashList
					data={items}
					renderItem={({ item }) => {
						const thumbId = item.episode?.imageId ?? item.backdrop?.id ?? null;
						return (
							<AppPressable style={styles.row} onPress={() => router.push(`/details/${item.metadata.id}`)}>
								<View style={[styles.thumb, { backgroundColor: colors.surfaceElevated }]}>
									{thumbId !== null ? (
										<Image
											source={{ uri: resolveImageUrl(serverUrl, thumbId, { width: 220, cacheKey: item.backdrop?.updatedAt ?? undefined }) }}
											style={StyleSheet.absoluteFill}
											contentFit="cover"
											recyclingKey={item.metadata.id}
											cachePolicy="memory-disk"
										/>
									) : null}
								</View>
								<View style={styles.rowBody}>
									<AppText variant="body" numberOfLines={1}>
										{item.metadata.title}
									</AppText>
									{item.episode ? (
										<AppText variant="caption" color={colors.textMuted}>
											{t().detailsEpisodeLabel(item.episode.episodeNumber, item.episode.title)}
										</AppText>
									) : null}
								</View>
								<AppText variant="caption" color={colors.textMuted} style={styles.date}>
									{formatShortDate(item.watchedAt)}
								</AppText>
							</AppPressable>
						);
					}}
					keyExtractor={(item) => item.id}
					onEndReachedThreshold={0.5}
					onEndReached={() => {
						loadNextPage(query);
					}}
					ListFooterComponent={listFooter}
				/>
			</QueryState>
			<ConfirmDialog
				visible={clearVisible}
				title={t().historyClearTitle()}
				message={t().historyClearMessage()}
				confirmLabel={t().historyClear()}
				cancelLabel={t().confirmCancel()}
				destructive
				loading={clearHistory.isPending}
				onConfirm={() => {
					clearHistory.mutate(undefined, {
						onSuccess: () => {
							showToast(t().historyCleared(), "success");
							setClearVisible(false);
						},
						onError: () => showToast(t().errorGeneric(), "error"),
					});
				}}
				onCancel={() => setClearVisible(false)}
			/>
		</Screen>
	);
}
