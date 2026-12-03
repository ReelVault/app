import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import History from "lucide-react-native/icons/history";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { AppButton } from "@/components/ui/app-button";
import { AppPressable } from "@/components/ui/app-pressable";
import { AppText } from "@/components/ui/app-text";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { QueryState } from "@/components/ui/query-state";
import { rowStyle } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { ScreenHeader } from "@/components/ui/screen-header";
import { showToast } from "@/components/ui/toast-store";
import { useServerUrl } from "@/features/browse/hooks";
import { useClearWatchedHistory, useWatchedHistory } from "@/features/settings/hooks";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { resolveImageUrl } from "@/lib/media-images";
import { layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const THUMB_WIDTH = 96;

const styles = StyleSheet.create({
	list: {
		paddingHorizontal: layout.screenX,
	},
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
});

export default function HistoryScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const { name } = useLocalSearchParams<{ name?: string }>();
	const query = useWatchedHistory();
	const clearHistory = useClearWatchedHistory();
	const [clearVisible, setClearVisible] = useState(false);
	const items = (query.data?.pages ?? []).flatMap((page) => page.data);
	const title = typeof name === "string" && name.length > 0 ? name : t().settingsHistory();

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
									{new Date(item.watchedAt).toLocaleDateString()}
								</AppText>
							</AppPressable>
						);
					}}
					keyExtractor={(item) => item.id}
					contentContainerStyle={styles.list}
					onEndReachedThreshold={0.5}
					onEndReached={() => {
						if (query.hasNextPage && !query.isFetchingNextPage) detach(query.fetchNextPage());
					}}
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
					setClearVisible(false);
					clearHistory.mutate(undefined, {
						onSuccess: () => showToast(t().historyCleared(), "success"),
						onError: () => showToast(t().errorGeneric(), "error"),
					});
				}}
				onCancel={() => setClearVisible(false)}
			/>
		</Screen>
	);
}
