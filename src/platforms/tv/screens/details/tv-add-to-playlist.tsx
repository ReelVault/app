import Plus from "lucide-react-native/icons/plus";
import type { ReactNode } from "react";
import { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";

import { useServerUrl } from "@/common/features/browse/hooks";
import { useAddPlaylistItem, useCreatePlaylist, usePlaylists } from "@/common/features/playlists/hooks";
import { playlistListErrorFocus } from "@/common/features/playlists/playlist-logic";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/common/ui/query-retry";
import { tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvDialog } from "@/platforms/tv/ui/tv-dialog";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";

const PANEL_GAP = tvSize(12);
const LIST_MAX_HEIGHT = tvSize(320);
const ROW_FOCUS_ROOM = tvSize(28);

const styles = StyleSheet.create({
	list: {
		maxHeight: LIST_MAX_HEIGHT,
		marginHorizontal: -16,
	},
	listContent: {
		gap: PANEL_GAP,
		// A full-width row grows past its own width when focused, and the list clips at its edges.
		paddingHorizontal: ROW_FOCUS_ROOM,
		paddingVertical: 8,
	},
});

interface TvAddToPlaylistProps {
	metadataId: string;
	onClose: () => void;
}

export function TvAddToPlaylist({ metadataId, onClose }: TvAddToPlaylistProps) {
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const query = usePlaylists();
	const createPlaylist = useCreatePlaylist();
	const addItem = useAddPlaylistItem();
	const playlists = query.data?.data ?? [];
	// A refetch after a failure with no data reads as loading again; the latch keeps the error
	// branch (with its autofocused retry) mounted until the refetch settles.
	const listFailed = useRetryAfterFailure(query.isLoading, query.isError, retryResetKeyWithIdentity(serverUrl, activeProfileId));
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
			onSuccess: (playlist) => addTo(playlist.id, playlist.name ?? trimmed),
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
	} else if (listFailed) {
		body = (
			<>
				<TvText variant="caption">{t().errorGeneric()}</TvText>
				<TvAutoFocus active={playlistListErrorFocus(listFailed) === "retry"}>
					<TvButton primary label={t().retryButton()} onPress={() => detach(query.refetch())} />
				</TvAutoFocus>
				<TvButton label={t().confirmCancel()} onPress={onClose} />
			</>
		);
	} else if (query.isLoading) {
		body = <TvText variant="caption">{t().loadingGeneric()}</TvText>;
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
						label={`${playlist.name ?? t().tabMyList()} · ${t().playlistItemsCount(playlist.itemCount)}`}
						disabled={addItem.isPending}
						onPress={() => addTo(playlist.id, playlist.name ?? t().tabMyList())}
					/>
				)}
				ListEmptyComponent={<TvText variant="caption">{t().playlistsEmpty()}</TvText>}
				ListFooterComponent={<TvButton label={t().confirmCancel()} onPress={onClose} />}
			/>
		);
	}

	return (
		<TvDialog title={t().playlistAddTo()} onClose={onClose}>
			{body}
		</TvDialog>
	);
}
