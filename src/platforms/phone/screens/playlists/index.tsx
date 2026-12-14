import type { Playlist } from "@reelvault/sdk/common";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import ListVideo from "lucide-react-native/icons/list-video";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useCreatePlaylist, useDeletePlaylist, usePlaylists, useRenamePlaylist } from "@/common/features/playlists/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { showToast } from "@/common/lib/toast-store";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { ConfirmDialog } from "@/platforms/phone/ui/confirm-dialog";
import { Dialog } from "@/platforms/phone/ui/dialog";
import { IconButton } from "@/platforms/phone/ui/icon-button";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Row } from "@/platforms/phone/ui/row";
import { Screen } from "@/platforms/phone/ui/screen";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, layout, radius, spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	createRow: {
		paddingBottom: spacing.sm,
	},
	listContent: {
		paddingBottom: spacing.xxl,
		gap: spacing.md,
	},
	card: {
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.sm,
		padding: spacing.md,
		borderRadius: radius.lg,
	},
	main: {
		flex: 1,
		flexDirection: "row",
		alignItems: "center",
		gap: spacing.md,
		minHeight: layout.touchTarget,
	},
	tile: {
		width: layout.touchTarget,
		height: layout.touchTarget,
		borderRadius: radius.md,
		alignItems: "center",
		justifyContent: "center",
	},
	text: {
		flex: 1,
	},
	actions: {
		flexDirection: "row",
		gap: spacing.xs,
	},
	button: {
		flex: 1,
	},
});

type PlaylistEditor = { mode: "create" } | { mode: "rename"; playlist: Playlist };

function onSaveError(): void {
	showToast(t().errorGeneric(), "error");
}

function PlaylistRow({
	playlist,
	onOpen,
	onRename,
	onDelete,
}: {
	playlist: Playlist;
	onOpen: () => void;
	onRename: () => void;
	onDelete: () => void;
}) {
	const { colors } = useTheme();
	const displayName = playlist.name ?? t().tabMyList();
	return (
		<View style={[styles.card, { backgroundColor: colors.surface }]}>
			<AppPressable style={styles.main} onPress={onOpen} accessibilityLabel={displayName}>
				<View style={[styles.tile, { backgroundColor: colors.surfaceElevated }]}>
					<ListVideo size={iconSize.md} color={colors.accent} />
				</View>
				<Stack gap="xs" style={styles.text}>
					<AppText variant="body" numberOfLines={2}>
						{displayName}
					</AppText>
					<AppText variant="caption">{t().playlistItemsCount(playlist.itemCount)}</AppText>
				</Stack>
			</AppPressable>
			{playlist.kind === "custom" ? (
				<View style={styles.actions}>
					<IconButton label={t().playlistRename()} onPress={onRename}>
						<Pencil size={iconSize.md} color={colors.textPrimary} />
					</IconButton>
					<IconButton label={t().playlistDelete()} onPress={onDelete}>
						<Trash2 size={iconSize.md} color={colors.danger} />
					</IconButton>
				</View>
			) : null}
		</View>
	);
}

export default function PlaylistsScreen() {
	const router = useRouter();
	const { colors } = useTheme();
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

	return (
		<Screen>
			<AppBar title={t().playlistsTitle()} onBack={() => router.back()} />
			<View style={styles.createRow}>
				<AppButton label={t().playlistCreate()} icon={<Plus size={iconSize.md} color={colors.textPrimary} />} onPress={openCreate} />
			</View>
			{staleErrorVisible({ queryFailed: query.isError, hasData: playlists.length > 0 }) ? (
				<Stack gap="sm" style={styles.createRow}>
					<AppText variant="caption">{t().errorGeneric()}</AppText>
					<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(query.refetch())} />
				</Stack>
			) : null}
			<QueryState
				loading={query.isLoading}
				failed={query.isError && playlists.length === 0}
				onRetry={() => detach(query.refetch())}
				empty={playlists.length === 0}
				icon={ListVideo}
				emptyTitle={t().playlistsEmpty()}
				emptyActionLabel={t().playlistCreate()}
				onEmptyAction={openCreate}
			>
				<FlashList
					data={playlists}
					keyExtractor={(item) => item.id}
					contentContainerStyle={styles.listContent}
					renderItem={({ item }) => (
						<PlaylistRow
							playlist={item}
							onOpen={() => router.push({ pathname: `/playlists/${item.id}`, params: { name: item.name ?? t().tabMyList() } })}
							onRename={() => openRename(item)}
							onDelete={() => setDeleting(item)}
						/>
					)}
				/>
			</QueryState>
			{editor !== undefined ? (
				<Dialog onClose={() => setEditor(undefined)}>
					<AppText variant="heading">{editor.mode === "create" ? t().playlistCreate() : t().playlistRename()}</AppText>
					<AppTextInput
						label={t().playlistNameLabel()}
						value={name}
						onChangeText={setName}
						autoCapitalize="sentences"
						autoCorrect={false}
						returnKeyType="done"
						onSubmitEditing={saveEditor}
						accessibilityLabel={t().playlistNameLabel()}
					/>
					<Row gap="sm" justify="flex-end">
						<AppButton label={t().confirmCancel()} variant="ghost" style={styles.button} onPress={() => setEditor(undefined)} />
						<AppButton
							label={t().saveButton()}
							style={styles.button}
							loading={busy}
							disabled={name.trim().length === 0}
							onPress={saveEditor}
						/>
					</Row>
				</Dialog>
			) : null}
			<ConfirmDialog
				visible={deleting !== undefined}
				title={t().playlistDeleteTitle()}
				message={deleting !== undefined ? t().playlistDeleteMessage(deleting.name ?? t().tabMyList()) : undefined}
				confirmLabel={t().playlistDelete()}
				cancelLabel={t().confirmCancel()}
				destructive
				loading={deletePlaylist.isPending}
				onConfirm={confirmDelete}
				onCancel={() => setDeleting(undefined)}
			/>
		</Screen>
	);
}
