import type { PlaybackCommand } from "@reelvault/sdk";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { showToast } from "@/components/ui/toast-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";

const ACTIVE_POLL_MS = 2_500;
const IDLE_POLL_MS = 10_000;
// The player publishes its new state with a heartbeat right after it executes the command.
const FOLLOW_UP_REFRESH_MS = 1_000;

export function useRemoteSessions() {
	return useQuery({
		queryKey: queryKeys.playbackSessions,
		queryFn: () => reelvault.playbackSessions.listMine(),
		refetchInterval: (query) => ((query.state.data?.data.length ?? 0) > 0 ? ACTIVE_POLL_MS : IDLE_POLL_MS),
	});
}

/** Total runtime of the session's file in seconds; the session summary only carries the current position. */
export function useSessionDuration(mediaFileId: string): number | null {
	const query = useQuery({
		queryKey: ["playback", "duration", mediaFileId] as const,
		queryFn: async () => (await reelvault.playbackSessions.getView(mediaFileId)).mediaFile.duration,
		staleTime: Number.POSITIVE_INFINITY,
	});
	return query.data ?? null;
}

interface RemoteCommandInput {
	sessionId: string;
	command: PlaybackCommand;
}

export function useRemoteCommand() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ sessionId, command }: RemoteCommandInput) => reelvault.playbackSessions.sendCommand(sessionId, command),
		onSuccess: async (result) => {
			if (!result.delivered) showToast(t().remoteOffline(), "error");
			await queryClient.invalidateQueries({ queryKey: queryKeys.playbackSessions });
			setTimeout(() => detach(queryClient.invalidateQueries({ queryKey: queryKeys.playbackSessions })), FOLLOW_UP_REFRESH_MS);
		},
		onError: () => showToast(t().errorGeneric(), "error"),
	});
}

export function useReleaseAllSessions() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => reelvault.playbackSessions.releaseMine(),
		onSuccess: async (result) => {
			showToast(t().remoteClosedCount(result.closed), "success");
			await queryClient.invalidateQueries({ queryKey: queryKeys.playbackSessions });
		},
		onError: () => showToast(t().errorGeneric(), "error"),
	});
}
