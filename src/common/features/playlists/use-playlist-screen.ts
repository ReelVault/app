import { useLocalSearchParams } from "expo-router";

import { useServerUrl } from "@/common/features/browse/hooks";
import { usePlaylist, usePlaylistItems, useRemovePlaylistItem, useReorderPlaylistItems } from "@/common/features/playlists/hooks";
import { movedPlaylistItemIds, playlistDetailFailure } from "@/common/features/playlists/playlist-logic";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

/**
 * Shared state of the playlist detail screens: the route id, the playlist and
 * items queries, the move/remove item actions and the failed / stale-error
 * flags. Each platform renders the rows with its own controls; TV wraps
 * `retry` with its delayed-retry state over the same queries.
 */
export function usePlaylistScreen() {
	const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
	const playlistId = typeof id === "string" ? id : "";
	const serverUrl = useServerUrl();
	const playlistQuery = usePlaylist(playlistId);
	const itemsQuery = usePlaylistItems(playlistId);
	const removeItem = useRemovePlaylistItem();
	const reorderItems = useReorderPlaylistItems();
	const playlist = playlistQuery.data;
	const items = itemsQuery.data?.data ?? [];
	const title = playlist?.name ?? name ?? t().playlistsTitle();
	const loading = playlistQuery.isLoading || itemsQuery.isLoading;
	const { failed, staleError } = playlistDetailFailure({
		playlistFailed: playlistQuery.isError,
		hasPlaylist: playlist !== undefined,
		itemsFailed: itemsQuery.isError,
		itemCount: items.length,
	});

	const retry = (): void => {
		if (playlistQuery.isError) detach(playlistQuery.refetch());
		if (itemsQuery.isError) detach(itemsQuery.refetch());
	};

	const moveItem = (itemId: string, direction: -1 | 1): void => {
		const itemIds = movedPlaylistItemIds(
			items.map((item) => item.id),
			itemId,
			direction,
		);
		if (itemIds === undefined) return;
		reorderItems.mutate({ playlistId, itemIds }, { onError: () => showToast(t().errorGeneric(), "error") });
	};

	const removePlaylistItem = (itemId: string): void => {
		removeItem.mutate(
			{ playlistId, itemId },
			{
				onSuccess: () => showToast(t().playlistItemRemoved(), "success"),
				onError: () => showToast(t().errorGeneric(), "error"),
			},
		);
	};

	const busy = removeItem.isPending || reorderItems.isPending;

	return {
		playlistId,
		serverUrl,
		playlistQuery,
		itemsQuery,
		playlist,
		items,
		title,
		loading,
		failed,
		staleError,
		retry,
		moveItem,
		removePlaylistItem,
		busy,
	};
}
