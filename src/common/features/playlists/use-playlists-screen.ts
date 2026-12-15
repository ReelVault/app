import type { Playlist } from "@reelvault/sdk/common";
import { useState } from "react";
import { useCreatePlaylist, useDeletePlaylist, usePlaylists, useRenamePlaylist } from "@/common/features/playlists/hooks";
import { t } from "@/common/i18n/messages";
import { showToast } from "@/common/lib/toast-store";

export type PlaylistEditor = { mode: "create" } | { mode: "rename"; playlist: Playlist };

function onSaveError(): void {
	showToast(t().errorGeneric(), "error");
}

/**
 * Shared state of the playlists screens: the list query and the create /
 * rename editor plus the delete confirmation, with their toasts. Phone and TV
 * render the editor and the confirmation with their own controls.
 */
export function usePlaylistsScreen() {
	const query = usePlaylists();
	const createPlaylist = useCreatePlaylist();
	const renamePlaylist = useRenamePlaylist();
	const deletePlaylist = useDeletePlaylist();
	const playlists = query.data?.data ?? [];
	const [editor, setEditor] = useState<PlaylistEditor>();
	const [name, setName] = useState("");
	const [deleting, setDeleting] = useState<Playlist>();

	const openCreate = (): void => {
		setName("");
		setEditor({ mode: "create" });
	};

	const openRename = (playlist: Playlist): void => {
		setName(playlist.name ?? "");
		setEditor({ mode: "rename", playlist });
	};

	const closeEditor = (): void => {
		setEditor(undefined);
	};

	const saveEditor = (): void => {
		const trimmed = name.trim();
		if (trimmed.length === 0 || editor === undefined) return;
		const onSuccess = (): void => {
			showToast(editor.mode === "create" ? t().playlistCreated() : t().playlistRenamed(), "success");
			setEditor(undefined);
		};
		if (editor.mode === "create") {
			createPlaylist.mutate(trimmed, { onSuccess, onError: onSaveError });
		} else {
			renamePlaylist.mutate({ playlistId: editor.playlist.id, name: trimmed }, { onSuccess, onError: onSaveError });
		}
	};

	const confirmDelete = (): void => {
		if (deleting === undefined) return;
		deletePlaylist.mutate(deleting.id, {
			onSuccess: () => {
				showToast(t().playlistDeleted(), "success");
				setDeleting(undefined);
			},
			onError: () => showToast(t().errorGeneric(), "error"),
		});
	};

	const busy = createPlaylist.isPending || renamePlaylist.isPending;

	return {
		query,
		playlists,
		editor,
		name,
		setName,
		deleting,
		setDeleting,
		openCreate,
		openRename,
		closeEditor,
		saveEditor,
		confirmDelete,
		busy,
		deletePending: deletePlaylist.isPending,
	};
}
