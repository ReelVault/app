import type { PlaybackCommand } from "@reelvault/sdk";
import { useRouter } from "expo-router";
import Cast from "lucide-react-native/icons/cast";
import ListX from "lucide-react-native/icons/list-x";
import { useState } from "react";
import { StyleSheet } from "react-native";

import { useServerUrl } from "@/common/features/browse/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { staleErrorVisible } from "@/common/lib/stale-error";
import { useTheme } from "@/common/lib/theme-context";
import { useReleaseAllSessions, useRemoteCommand, useRemoteSessions } from "@/platforms/phone/features/remote/use-remote";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { ConfirmDialog } from "@/platforms/phone/ui/confirm-dialog";
import { IconButton } from "@/platforms/phone/ui/icon-button";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { RemoteSessionCard } from "@/platforms/phone/ui/remote/remote-session-card";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize, spacing } from "@/platforms/phone/ui/tokens";

const MAX_CONTENT_WIDTH = 560;

const styles = StyleSheet.create({
	content: {
		width: "100%",
		maxWidth: MAX_CONTENT_WIDTH,
		alignSelf: "center",
		paddingBottom: spacing.xxl,
	},
});

export default function RemoteScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const serverUrl = useServerUrl();
	const query = useRemoteSessions();
	const command = useRemoteCommand();
	const releaseAll = useReleaseAllSessions();
	const sessions = query.data?.data ?? [];
	const [stopSessionId, setStopSessionId] = useState<string | null>(null);
	const [confirmCloseAll, setConfirmCloseAll] = useState(false);

	function sendCommand(sessionId: string, body: PlaybackCommand, onSettled: () => void) {
		command.mutate({ sessionId, command: body }, { onSettled });
	}

	return (
		<Screen scroll>
			<AppBar
				title={t().remoteTitle()}
				onBack={() => router.back()}
				actions={
					sessions.length > 0 ? (
						<IconButton label={t().remoteCloseAll()} onPress={() => setConfirmCloseAll(true)}>
							<ListX size={iconSize.md} color={colors.textPrimary} />
						</IconButton>
					) : undefined
				}
			/>
			<QueryState
				loading={query.isLoading}
				failed={query.isError && sessions.length === 0}
				onRetry={() => detach(query.refetch())}
				empty={sessions.length === 0}
				icon={Cast}
				emptyTitle={t().remoteEmpty()}
				emptyMessage={t().remoteEmptyHint()}
				skeleton={<SkeletonGrid rows={1} />}
			>
				<Stack gap="lg" style={styles.content}>
					{staleErrorVisible({ queryFailed: query.isError, hasData: sessions.length > 0 }) ? (
						<Stack gap="sm">
							<AppText variant="caption">{t().errorGeneric()}</AppText>
							<AppButton label={t().retryButton()} variant="ghost" onPress={() => detach(query.refetch())} />
						</Stack>
					) : null}
					{sessions.map((session) => (
						<RemoteSessionCard
							key={session.sessionId}
							session={session}
							serverUrl={serverUrl}
							onCommand={sendCommand}
							onStop={setStopSessionId}
						/>
					))}
				</Stack>
			</QueryState>
			<ConfirmDialog
				visible={stopSessionId !== null}
				title={t().remoteStopTitle()}
				message={t().remoteStopMessage()}
				confirmLabel={t().remoteStop()}
				cancelLabel={t().confirmCancel()}
				destructive
				onConfirm={() => {
					if (stopSessionId === null) return;
					const sessionId = stopSessionId;
					command.mutate({ sessionId, command: { type: "stop" } }, { onSuccess: () => setStopSessionId(null) });
				}}
				onCancel={() => setStopSessionId(null)}
			/>
			<ConfirmDialog
				visible={confirmCloseAll}
				title={t().remoteCloseAllTitle()}
				message={t().remoteCloseAllMessage()}
				confirmLabel={t().remoteCloseAll()}
				cancelLabel={t().confirmCancel()}
				destructive
				loading={releaseAll.isPending}
				onConfirm={() => {
					releaseAll.mutate(undefined, { onSuccess: () => setConfirmCloseAll(false) });
				}}
				onCancel={() => setConfirmCloseAll(false)}
			/>
		</Screen>
	);
}
