import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import Cast from "lucide-react-native/icons/cast";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Square from "lucide-react-native/icons/square";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { QueryState } from "@/components/ui/query-state";
import { Row } from "@/components/ui/row";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { Stack } from "@/components/ui/stack";
import { showToast } from "@/components/ui/toast-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { formatClock } from "@/lib/duration";
import { iconSize, layout, radius, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const SEEK_STEP_SECONDS = 10;

const styles = StyleSheet.create({
	content: {
		paddingHorizontal: layout.screenX,
		paddingBottom: spacing.xxl,
	},
	card: {
		padding: spacing.lg,
		borderRadius: radius.lg,
		gap: spacing.md,
	},
	control: {
		flex: 1,
	},
});

function sessionStatus(paused: boolean | null | undefined, positionSeconds: number | null | undefined): string {
	const state = paused === true ? t().remotePaused() : t().remotePlaying();
	return `${state} · ${formatClock(positionSeconds)}`;
}

export default function RemoteScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const query = useQuery({
		queryKey: queryKeys.playbackSessions,
		queryFn: () => reelvault.playbackSessions.listMine(),
	});
	const sessions = query.data?.data ?? [];
	const [stopSessionId, setStopSessionId] = useState<string | null>(null);

	const command = useMutation({
		mutationFn: ({ sessionId, body }: { sessionId: string; body: Parameters<typeof reelvault.playbackSessions.sendCommand>[1] }) =>
			reelvault.playbackSessions.sendCommand(sessionId, body),
		onSuccess: () => {
			detach(query.refetch());
		},
		onError: () => showToast(t().errorGeneric(), "error"),
	});

	return (
		<Screen scroll>
			<AppBar title={t().remoteTitle()} onBack={() => router.back()} />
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
					{sessions.map((session) => {
						const busy = command.isPending;
						return (
							<View key={session.sessionId} style={[styles.card, { backgroundColor: colors.surface }]}>
								<AppText variant="heading" numberOfLines={2}>
									{session.title}
								</AppText>
								<AppText variant="caption">{sessionStatus(session.paused, session.positionSeconds)}</AppText>
								<Row gap="sm">
									<AppButton
										label={`-${SEEK_STEP_SECONDS}s`}
										variant="ghost"
										icon={<RotateCcw size={iconSize.md} color={colors.textPrimary} />}
										disabled={busy}
										style={styles.control}
										onPress={() => command.mutate({ sessionId: session.sessionId, body: { type: "seek", relative: -SEEK_STEP_SECONDS } })}
									/>
									<AppButton
										label={session.paused ? t().remotePlay() : t().remotePause()}
										variant="primary"
										icon={
											session.paused ? (
												<Play size={iconSize.md} color={colors.onAccent} />
											) : (
												<Pause size={iconSize.md} color={colors.onAccent} />
											)
										}
										disabled={busy}
										style={styles.control}
										onPress={() => command.mutate({ sessionId: session.sessionId, body: { type: session.paused ? "play" : "pause" } })}
									/>
									<AppButton
										label={`+${SEEK_STEP_SECONDS}s`}
										variant="ghost"
										icon={<RotateCw size={iconSize.md} color={colors.textPrimary} />}
										disabled={busy}
										style={styles.control}
										onPress={() => command.mutate({ sessionId: session.sessionId, body: { type: "seek", relative: SEEK_STEP_SECONDS } })}
									/>
									<AppButton
										label={t().remoteStop()}
										variant="danger"
										icon={<Square size={iconSize.md} color={colors.textPrimary} />}
										disabled={busy}
										style={styles.control}
										onPress={() => setStopSessionId(session.sessionId)}
									/>
								</Row>
							</View>
						);
					})}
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
					if (stopSessionId !== null) command.mutate({ sessionId: stopSessionId, body: { type: "stop" } });
					setStopSessionId(null);
				}}
				onCancel={() => setStopSessionId(null)}
			/>
		</Screen>
	);
}
