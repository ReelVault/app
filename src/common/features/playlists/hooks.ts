import { useMutation, useQuery } from "@tanstack/react-query";
import { metadataCardFields } from "@/common/api/queries/fields";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { sortedPlaylistItems } from "@/common/features/playlists/playlist-logic";
import { useSessionStore } from "@/common/features/session/session-store";
import { detach } from "@/common/lib/detach";

function useSessionReady(): boolean {
	return useSessionStore((state) => state.status === "ready");
}

// The server caps a profile at 100 playlists, so the default page holds them all.
export function usePlaylists() {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.playlists,
		queryFn: () => reelvault.playlists.list(),
		staleTime: 300_000,
		enabled: ready,
	});
}

export function usePlaylist(playlistId: string) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.playlist(playlistId),
		queryFn: () => reelvault.playlists.get(playlistId),
		staleTime: 300_000,
		enabled: ready && playlistId.length > 0,
	});
}

// Reordering names every item, so the detail reads the whole list (the server's item cap) with each title's card in one request.
export function usePlaylistItems(playlistId: string) {
	const ready = useSessionReady();
	return useQuery({
		queryKey: queryKeys.playlistItems(playlistId),
		queryFn: async () => {
			const response = await reelvault.playlists.listItems(playlistId, { limit: 500, include: ["metadata"], fields: metadataCardFields });
			return { ...response, data: sortedPlaylistItems(response.data) };
		},
		staleTime: 60_000,
		enabled: ready && playlistId.length > 0,
	});
}

function invalidatePlaylists(playlistId?: string): void {
	detach(queryClient.invalidateQueries({ queryKey: queryKeys.playlists }));
	if (playlistId !== undefined) {
		detach(queryClient.invalidateQueries({ queryKey: queryKeys.playlist(playlistId) }));
		detach(queryClient.invalidateQueries({ queryKey: queryKeys.playlistItems(playlistId) }));
	}
}

export function useCreatePlaylist() {
	return useMutation({
		mutationFn: (name: string) => reelvault.playlists.create({ name }),
		onSuccess: () => invalidatePlaylists(),
	});
}

export function useRenamePlaylist() {
	return useMutation({
		mutationFn: ({ playlistId, name }: { playlistId: string; name: string }) => reelvault.playlists.rename(playlistId, { name }),
		onSuccess: (_playlist, { playlistId }) => invalidatePlaylists(playlistId),
	});
}

export function useDeletePlaylist() {
	return useMutation({
		mutationFn: (playlistId: string) => reelvault.playlists.delete(playlistId),
		onSuccess: (_void, playlistId) => {
			invalidatePlaylists(playlistId);
			queryClient.removeQueries({ queryKey: queryKeys.playlist(playlistId) });
			queryClient.removeQueries({ queryKey: queryKeys.playlistItems(playlistId) });
		},
	});
}

export function useAddPlaylistItem() {
	return useMutation({
		mutationFn: ({ playlistId, metadataId }: { playlistId: string; metadataId: string }) =>
			reelvault.playlists.addItem(playlistId, { metadataId }),
		onSuccess: (_item, { playlistId }) => invalidatePlaylists(playlistId),
	});
}

export function useRemovePlaylistItem() {
	return useMutation({
		mutationFn: ({ playlistId, itemId }: { playlistId: string; itemId: string }) => reelvault.playlists.removeItem(playlistId, itemId),
		onSuccess: (_void, { playlistId }) => invalidatePlaylists(playlistId),
	});
}

export function useReorderPlaylistItems() {
	return useMutation({
		mutationFn: ({ playlistId, itemIds }: { playlistId: string; itemIds: string[] }) =>
			reelvault.playlists.reorder(playlistId, { itemIds }),
		// Settled either way: a failed save refetches the saved order, which replaces the unsaved local one.
		onSettled: (_void, _error, { playlistId }) => invalidatePlaylists(playlistId),
	});
}
