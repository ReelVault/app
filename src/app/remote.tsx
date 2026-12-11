import type { PlaybackCommand } from "@reelvault/sdk";
import { useRouter } from "expo-router";
import Cast from "lucide-react-native/icons/cast";
import ListX from "lucide-react-native/icons/list-x";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { RemoteSessionCard } from "@/components/remote/remote-session-card";
import { AppBar } from "@/components/ui/app-bar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IconButton } from "@/components/ui/icon-button";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
import { useServerUrl } from "@/features/browse/hooks";
import { useReleaseAllSessions, useRemoteCommand, useRemoteSessions } from "@/features/remote/use-remote";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { iconSize, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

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
				failed={query.isError}
				onRetry={() => detach(query.refetch())}
				empty={sessions.length === 0}
				icon={Cast}
				emptyTitle={t().remoteEmpty()}
				emptyMessage={t().remoteEmptyHint()}
				skeleton={<SkeletonGrid rows={1} />}
			>
				<Stack gap="lg" style={styles.content}>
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
					if (stopSessionId !== null) command.mutate({ sessionId: stopSessionId, command: { type: "stop" } });
					setStopSessionId(null);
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
					releaseAll.mutate();
					setConfirmCloseAll(false);
				}}
				onCancel={() => setConfirmCloseAll(false)}
			/>
		</Screen>
	);
}
