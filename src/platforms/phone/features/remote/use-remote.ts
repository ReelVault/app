import type { PlaybackCommand } from "@reelvault/sdk";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

// Realtime is the primary source; this is only a safety net when the socket is down (resync detects a dead socket within ~10 s).
const FALLBACK_POLL_MS = 30_000;
// The player publishes its new state with a heartbeat right after it executes the command.
const FOLLOW_UP_REFRESH_MS = 1_000;

export function useRemoteSessions() {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		queryKey: queryKeys.playbackSessions,
		queryFn: () => reelvault.playbackSessions.listMine(),
		enabled: ready,
		refetchInterval: FALLBACK_POLL_MS,
	});
}

interface RemoteCommandInput {
	sessionId: string;
	command: PlaybackCommand;
}

export function useRemoteCommand() {
	const queryClient = useQueryClient();
	const followUpTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

	useEffect(
		() => () => {
			if (followUpTimer.current !== undefined) clearTimeout(followUpTimer.current);
		},
		[],
	);

	return useMutation({
		mutationFn: ({ sessionId, command }: RemoteCommandInput) => reelvault.playbackSessions.sendCommand(sessionId, command),
		onSuccess: async (result) => {
			if (!result.delivered) showToast(t().remoteOffline(), "error");
			await queryClient.invalidateQueries({ queryKey: queryKeys.playbackSessions });
			if (followUpTimer.current !== undefined) clearTimeout(followUpTimer.current);
			followUpTimer.current = setTimeout(
				() => detach(queryClient.invalidateQueries({ queryKey: queryKeys.playbackSessions })),
				FOLLOW_UP_REFRESH_MS,
			);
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
