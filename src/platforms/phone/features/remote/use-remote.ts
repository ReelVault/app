import type { PlaybackCommand } from "@reelvault/sdk";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

// Realtime is the primary source; this is only a safety net when the socket is down (resync detects a dead socket within ~10 s).
const FALLBACK_POLL_MS = 30_000;
// The player publishes its new state with a heartbeat right after it executes the command.
const FOLLOW_UP_REFRESH_MS = 1_000;

export function useRemoteSessions() {
	return useQuery({
		queryKey: queryKeys.playbackSessions,
		queryFn: () => reelvault.playbackSessions.listMine(),
		refetchInterval: FALLBACK_POLL_MS,
	});
}

/** Total runtime of the session's file in seconds; the session summary only carries the current position. */
export function useSessionDuration(mediaFileId: string): number | null {
	const query = useQuery({
		queryKey: ["playback", "duration", mediaFileId] as const,
		queryFn: async () => (await reelvault.media.getById(mediaFileId, { fields: "duration" })).duration,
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
