import { useRouter } from "expo-router";
import ListVideo from "lucide-react-native/icons/list-video";
import Pencil from "lucide-react-native/icons/pencil";
import Plus from "lucide-react-native/icons/plus";
import Trash2 from "lucide-react-native/icons/trash-2";
import { FlatList, StyleSheet, View } from "react-native";

import { useServerUrl } from "@/common/features/browse/hooks";
import { PLAYLIST_NAME_MAX_LENGTH } from "@/common/features/playlists/playlist-logic";
import { usePlaylistsScreen } from "@/common/features/playlists/use-playlists-screen";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/common/ui/query-retry";
import { tvBleed, tvColors, tvMetrics, tvSize } from "@/platforms/tv/ui/tokens";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvAutoFocus } from "@/platforms/tv/ui/tv-focus-region";
import { TvListRow } from "@/platforms/tv/ui/tv-list-row";
import { TvPage } from "@/platforms/tv/ui/tv-page";
import { TvConfirmDialog } from "@/platforms/tv/ui/tv-panels";
import { TvText } from "@/platforms/tv/ui/tv-text";
import { TvTextField } from "@/platforms/tv/ui/tv-text-field";

const PANEL_WIDTH = tvSize(460);
const ROW_GAP = tvSize(12);

const styles = StyleSheet.create({
	listContent: {
		gap: ROW_GAP,
		paddingBottom: tvMetrics.safeBottom,
		paddingHorizontal: 12,
		paddingTop: 6,
	},
});

function PlaylistEditorPanel({
	mode,
	name,
	error,
	canSave,
	onChangeName,
	onClose,
	onSave,
}: {
	mode: "create" | "rename";
	name: string;
	error: string | undefined;
	canSave: boolean;
	onChangeName: (value: string) => void;
	onClose: () => void;
	onSave: () => void;
}): React.ReactNode {
	return (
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
			<TvText variant="heading">{mode === "create" ? t().playlistCreate() : t().playlistRename()}</TvText>
			<TvAutoFocus active>
				<TvTextField
					label={t().playlistNameLabel()}
					value={name}
					onChangeText={onChangeName}
					autoCapitalize="sentences"
					autoCorrect={false}
					maxLength={PLAYLIST_NAME_MAX_LENGTH}
					returnKeyType="done"
					onSubmitEditing={onSave}
					accessibilityLabel={t().playlistNameLabel()}
				/>
			</TvAutoFocus>
			{error ? (
				<TvText variant="caption" color={tvColors.danger}>
					{error}
				</TvText>
			) : null}
			<View style={{ flexDirection: "row", gap: ROW_GAP, justifyContent: "flex-end" }}>
				<TvButton label={t().confirmCancel()} onPress={onClose} />
				<TvButton primary label={t().saveButton()} disabled={!canSave} onPress={onSave} />
			</View>
		</View>
	);
}

export default function TvPlaylistsScreen() {
	const router = useRouter();
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const {
		query,
		playlists,
		editor,
		name,
		setName,
		error,
		deleting,
		setDeleting,
		openCreate,
		openRename,
		closeEditor,
		saveEditor,
		confirmDelete,
		canSave,
	} = usePlaylistsScreen();
	const showRetry = useRetryAfterFailure(
		query.isLoading,
		query.isError && playlists.length === 0,
		retryResetKeyWithIdentity(serverUrl, activeProfileId),
	);

	let body: React.ReactNode;
	if (editor !== undefined) {
		body = (
			<PlaylistEditorPanel
				mode={editor.mode}
				name={name}
				error={error}
				canSave={canSave}
				onChangeName={setName}
				onClose={closeEditor}
				onSave={saveEditor}
			/>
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
