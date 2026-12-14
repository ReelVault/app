import type { Playlist } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import ListVideo from "lucide-react-native/icons/list-video";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { useServerUrl } from "@/common/features/browse/hooks";
import { useCreatePlaylist, useDeletePlaylist, usePlaylists, useRenamePlaylist } from "@/common/features/playlists/hooks";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { showToast } from "@/common/lib/toast-store";
import { tvBleed, tvColors, tvMetrics } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvListRow } from "@/platforms/tv/ui/tv-list-row";
import { TvPage } from "@/platforms/tv/ui/tv-page";
import { TvConfirmDialog } from "@/platforms/tv/ui/tv-panels";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/platforms/tv/ui/tv-query-retry";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";

const PANEL_WIDTH = 460;
const ROW_GAP = 12;

const styles = StyleSheet.create({
	listContent: {
		gap: ROW_GAP,
		paddingBottom: tvMetrics.safeBottom,
		paddingHorizontal: 12,
		paddingTop: 6,
	},
});

type PlaylistEditor = { mode: "create" } | { mode: "rename"; playlist: Playlist };

function onSaveError(): void {
	showToast(t().errorGeneric(), "error");
}

export default function TvPlaylistsScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const query = usePlaylists();
	const createPlaylist = useCreatePlaylist();
	const renamePlaylist = useRenamePlaylist();
	const deletePlaylist = useDeletePlaylist();
	const playlists = query.data?.data ?? [];
	const [editor, setEditor] = useState<PlaylistEditor>();
	const [name, setName] = useState("");
	const [deleting, setDeleting] = useState<Playlist>();
	const showRetry = useRetryAfterFailure(
		query.isLoading,
		query.isError && playlists.length === 0,
		retryResetKeyWithIdentity(serverUrl, activeProfileId),
	);

	const openCreate = (): void => {
		setName("");
		setEditor({ mode: "create" });
	};

	const openRename = (playlist: Playlist): void => {
		setName(playlist.name ?? "");
		setEditor({ mode: "rename", playlist });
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

	let body: React.ReactNode;
	if (editor !== undefined) {
		body = (
			<View
				style={{
					width: PANEL_WIDTH,
					alignSelf: "center",
					gap: 16,
					padding: 32,
					borderRadius: tvMetrics.radiusLg,
					backgroundColor: tvColors.surface,
				}}
			>
				<TvText variant="heading">{editor.mode === "create" ? t().playlistCreate() : t().playlistRename()}</TvText>
				<TvAutoFocus active>
					<TvTextField
						label={t().playlistNameLabel()}
						value={name}
						onChangeText={setName}
						autoCapitalize="sentences"
						autoCorrect={false}
						returnKeyType="done"
						onSubmitEditing={saveEditor}
						accessibilityLabel={t().playlistNameLabel()}
					/>
				</TvAutoFocus>
				<View style={{ flexDirection: "row", gap: ROW_GAP, justifyContent: "flex-end" }}>
					<TvButton label={t().confirmCancel()} onPress={() => setEditor(undefined)} />
					<TvButton primary label={t().saveButton()} disabled={busy || name.trim().length === 0} onPress={saveEditor} />
				</View>
			</View>
		);
	} else if (showRetry) {
		body = (
			<View style={{ gap: 16, alignItems: "flex-start" }}>
				<TvText variant="body">{t().errorGeneric()}</TvText>
				<TvButton primary label={t().retryButton()} onPress={() => detach(query.refetch())} />
			</View>
		);
	} else if (query.isLoading) {
		body = <TvText variant="body">{t().loadingGeneric()}</TvText>;
	} else if (playlists.length === 0) {
		body = (
			<View style={{ gap: 16, alignItems: "flex-start" }}>
				<TvText variant="body">{t().playlistsEmpty()}</TvText>
				<TvButton primary label={t().playlistCreate()} icon={Plus} onPress={openCreate} />
			</View>
		);
	} else {
		body = (
			<FlatList
				removeClippedSubviews={false}
				data={playlists}
				keyExtractor={(item) => item.id}
				style={tvBleed.outer}
				contentContainerStyle={styles.listContent}
				renderItem={({ item, index }) => (
					<View style={{ flexDirection: "row", alignItems: "center", gap: ROW_GAP }}>
						<TvAutoFocus initial={index === 0} style={{ flex: 1 }}>
							<TvListRow
								icon={ListVideo}
								label={item.name ?? t().tabMyList()}
								value={t().playlistItemsCount(item.itemCount)}
								onPress={() => router.push({ pathname: `/playlists/${item.id}`, params: { name: item.name ?? t().tabMyList() } })}
							/>
						</TvAutoFocus>
						{item.kind === "custom" ? (
							<>
								<TvButton label={t().playlistRename()} icon={Pencil} onPress={() => openRename(item)} />
								<TvButton label={t().playlistDelete()} icon={Trash2} onPress={() => setDeleting(item)} />
							</>
						) : null}
					</View>
				)}
			/>
		);
	}

	return (
		<TvPage title={t().playlistsTitle()}>
			<View style={{ gap: 16, flex: 1 }}>
				{editor === undefined && playlists.length > 0 ? (
					<View>
						<TvButton primary label={t().playlistCreate()} icon={Plus} onPress={openCreate} />
					</View>
				) : null}
				{editor === undefined && staleErrorVisible({ queryFailed: query.isError, hasData: playlists.length > 0 }) ? (
					<View style={{ gap: 12, alignItems: "flex-start" }}>
						<TvText variant="body">{t().errorGeneric()}</TvText>
						<TvButton primary label={t().retryButton()} onPress={() => detach(query.refetch())} />
					</View>
				) : null}
				{body}
				{deleting === undefined ? null : (
					<TvConfirmDialog
						title={t().playlistDeleteTitle()}
						message={t().playlistDeleteMessage(deleting.name ?? t().tabMyList())}
						confirmLabel={t().playlistDelete()}
						cancelLabel={t().confirmCancel()}
						onConfirm={confirmDelete}
						onCancel={() => setDeleting(undefined)}
					/>
				)}
			</View>
		</TvPage>
	);
}
