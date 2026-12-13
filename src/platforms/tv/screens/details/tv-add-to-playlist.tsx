import Plus from "lucide-react-native/icons/plus";
import type { ReactNode } from "react";
import { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useAddPlaylistItem, useCreatePlaylist, usePlaylists } from "@/common/features/playlists/hooks";
import { t } from "@/common/i18n/messages";
import { showToast } from "@/common/lib/toast-store";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";
import { tvColors, tvMetrics } from "@/platforms/tv/ui/tv-theme";

const PANEL_GAP = 12;
const LIST_MAX_HEIGHT = 320;

const styles = StyleSheet.create({
	list: {
		maxHeight: LIST_MAX_HEIGHT,
	},
	listContent: {
		gap: PANEL_GAP,
		paddingHorizontal: 12,
		paddingVertical: 6,
	},
});

interface TvAddToPlaylistProps {
	metadataId: string;
	onClose: () => void;
}

export function TvAddToPlaylist({ metadataId, onClose }: TvAddToPlaylistProps) {
	const query = usePlaylists();
	const createPlaylist = useCreatePlaylist();
	const addItem = useAddPlaylistItem();
	const playlists = query.data?.data ?? [];
	const [creating, setCreating] = useState(false);
	const [name, setName] = useState("");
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
			onSuccess: (playlist) => addTo(playlist.id, playlist.name),
			onError: () => showToast(t().errorGeneric(), "error"),
		});
	};

	let body: ReactNode;
	if (creating) {
		body = (
			<>
				<TvAutoFocus active>
					<TvTextField
						label={t().playlistNameLabel()}
						value={name}
						onChangeText={setName}
						autoCapitalize="sentences"
						autoCorrect={false}
						returnKeyType="done"
						onSubmitEditing={createAndAdd}
						accessibilityLabel={t().playlistNameLabel()}
					/>
				</TvAutoFocus>
				<View style={{ flexDirection: "row", gap: PANEL_GAP }}>
					<TvButton label={t().confirmCancel()} onPress={() => setCreating(false)} />
					<TvButton primary label={t().playlistCreate()} disabled={busy || name.trim().length === 0} onPress={createAndAdd} />
				</View>
			</>
		);
	} else if (query.isLoading) {
		body = <TvText variant="caption">{t().loadingGeneric()}</TvText>;
	} else if (query.isError) {
		body = <TvText variant="caption">{t().errorGeneric()}</TvText>;
	} else {
		body = (
			<FlatList
				removeClippedSubviews={false}
				data={playlists}
				keyExtractor={(playlist) => playlist.id}
				style={styles.list}
				contentContainerStyle={styles.listContent}
				ListHeaderComponent={
					<TvAutoFocus active>
						<TvButton primary label={t().playlistCreate()} icon={Plus} disabled={busy} onPress={() => setCreating(true)} />
					</TvAutoFocus>
				}
				renderItem={({ item: playlist }) => (
					<TvButton
						label={`${playlist.name} · ${t().playlistItemsCount(playlist.itemCount)}`}
						disabled={addItem.isPending}
						onPress={() => addTo(playlist.id, playlist.name)}
					/>
				)}
				ListEmptyComponent={<TvText variant="caption">{t().playlistsEmpty()}</TvText>}
				ListFooterComponent={<TvButton label={t().confirmCancel()} onPress={onClose} />}
			/>
		);
	}

	return (
		<View
			style={{
				gap: PANEL_GAP,
				maxWidth: 640,
				padding: 20,
				borderRadius: tvMetrics.radiusLg,
				backgroundColor: tvColors.surface,
			}}
		>
			<TvText variant="heading">{t().playlistAddTo()}</TvText>
			{body}
		</View>
	);
}
