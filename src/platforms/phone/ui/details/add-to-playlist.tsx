import ListVideo from "lucide-react-native/icons/list-video";
import Plus from "lucide-react-native/icons/plus";
import type { ReactNode } from "react";
import { useState } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";

import { useAddPlaylistItem, useCreatePlaylist, usePlaylists } from "@/common/features/playlists/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { Dialog } from "@/platforms/phone/ui/dialog";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { sheetListMaxHeight } from "@/platforms/phone/ui/sheet-layout";
import { iconSize, layout, radius, spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	option: {
		...rowStyle({ gap: "md", align: "center", justify: "space-between" }),
		minHeight: layout.touchTarget,
		paddingHorizontal: spacing.md,
		borderRadius: radius.md,
	},
	label: {
		flex: 1,
	},
	button: {
		flex: 1,
	},
});

interface AddToPlaylistSheetProps {
	metadataId: string;
	onClose: () => void;
}

export function AddToPlaylistSheet({ metadataId, onClose }: AddToPlaylistSheetProps) {
	const { colors } = useTheme();
	const query = usePlaylists();
	const createPlaylist = useCreatePlaylist();
	const addItem = useAddPlaylistItem();
	const playlists = query.data?.data ?? [];
	const [creating, setCreating] = useState(false);
	const [name, setName] = useState("");
	const { height: windowHeight } = useWindowDimensions();
	const busy = createPlaylist.isPending || addItem.isPending;

	const addTo = (playlistId: string, playlistName: string): void => {
		addItem.mutate(
			{ playlistId, metadataId },
			{
				onSuccess: () => {
					showToast(t().playlistItemAdded(playlistName), "success");
					onClose();
				},
				onError: () => showToast(t().errorGeneric(), "error"),
			},
		);
	};

	const createAndAdd = (): void => {
		const trimmed = name.trim();
		if (trimmed.length === 0) return;
		createPlaylist.mutate(trimmed, {
			onSuccess: (playlist) => addTo(playlist.id, playlist.name ?? trimmed),
			onError: () => showToast(t().errorGeneric(), "error"),
		});
	};

	let body: ReactNode;
	if (creating) {
		body = (
			<>
				<AppTextInput
					label={t().playlistNameLabel()}
					value={name}
					onChangeText={setName}
					autoCapitalize="sentences"
					autoCorrect={false}
					returnKeyType="done"
					onSubmitEditing={createAndAdd}
					accessibilityLabel={t().playlistNameLabel()}
				/>
				<Row gap="sm" justify="flex-end">
					<AppButton label={t().confirmCancel()} variant="ghost" style={styles.button} onPress={() => setCreating(false)} />
					<AppButton
						label={t().playlistCreate()}
						style={styles.button}
						loading={busy}
						disabled={name.trim().length === 0}
						onPress={createAndAdd}
					/>
				</Row>
			</>
		);
	} else if (query.isLoading) {
		body = <AppText variant="caption">{t().loadingGeneric()}</AppText>;
	} else if (query.isError) {
		body = (
			<>
				<AppText variant="caption">{t().errorGeneric()}</AppText>
				<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(query.refetch())} />
			</>
		);
	} else {
		body = (
			<FlatList
				data={playlists}
				keyExtractor={(item) => item.id}
				style={{ maxHeight: sheetListMaxHeight(windowHeight) }}
				ListHeaderComponent={
					<AppPressable style={styles.option} onPress={() => setCreating(true)} disabled={busy}>
						<View style={styles.label}>
							<AppText>{t().playlistCreate()}</AppText>
						</View>
						<Plus size={iconSize.md} color={colors.accent} />
					</AppPressable>
				}
				renderItem={({ item }) => (
					<AppPressable
						style={styles.option}
						onPress={() => addTo(item.id, item.name ?? t().tabMyList())}
						disabled={addItem.isPending}
						accessibilityLabel={item.name ?? t().tabMyList()}
					>
						<View style={styles.label}>
							<AppText numberOfLines={1}>{item.name ?? t().tabMyList()}</AppText>
						</View>
						<AppText variant="caption">{t().playlistItemsCount(item.itemCount)}</AppText>
					</AppPressable>
				)}
				ListEmptyComponent={
					<View style={styles.option}>
						<ListVideo size={iconSize.md} color={colors.textMuted} />
						<View style={styles.label}>
							<AppText variant="caption">{t().playlistsEmpty()}</AppText>
						</View>
					</View>
				}
			/>
		);
	}

	return (
		<Dialog onClose={onClose}>
			<AppText variant="heading">{t().playlistAddTo()}</AppText>
			{body}
		</Dialog>
	);
}
