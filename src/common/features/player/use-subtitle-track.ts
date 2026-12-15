import type { PlaybackViewResponse } from "@reelvault/sdk/common";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { detach } from "@/common/lib/detach";
import { parseSubtitleTrack, type SubtitleCue } from "@/common/lib/srt";
import { subtitleContentId } from "./player-logic";

const NO_CUES: SubtitleCue[] = [];

/** The in-session choice wins over the session's track; undefined means no choice was made. */
export function activeSubtitleIdFor(
	subtitleOverride: string | null | undefined,
	sessionSubtitleId: string | null | undefined,
): string | null {
	return subtitleOverride !== undefined ? subtitleOverride : (sessionSubtitleId ?? null);
}

export function subtitlesVisibleFor(subtitleOverride: string | null | undefined, subtitlesEnabled: boolean | undefined): boolean {
	return subtitleOverride !== undefined ? subtitleOverride !== null : subtitlesEnabled === true;
}

export interface SubtitleTrack {
	cues: SubtitleCue[];
	/** The selected subtitle track's text could not be loaded; `cues` is empty, not "no subtitles". */
	subtitlesLoadFailed: boolean;
	retrySubtitles: () => void;
	subtitlesVisible: boolean;
	activeSubtitleId: string | null;
}

export interface UseSubtitleTrackArgs {
	ready: boolean;
	subtitles: PlaybackViewResponse["subtitles"];
	subtitleOverride: string | null | undefined;
	sessionSubtitleId: string | null | undefined;
	subtitlesEnabled: boolean | undefined;
}

export function useSubtitleTrack({
	ready,
	subtitles,
	subtitleOverride,
	sessionSubtitleId,
	subtitlesEnabled,
}: UseSubtitleTrackArgs): SubtitleTrack {
	const activeSubtitleId = activeSubtitleIdFor(subtitleOverride, sessionSubtitleId);
	const contentSubtitleId = subtitleContentId(subtitles, activeSubtitleId);
	const subtitlesQuery = useQuery({
		queryKey: queryKeys.subtitleContent(contentSubtitleId ?? ""),
		queryFn: () => reelvault.subtitles.getContent(contentSubtitleId ?? ""),
		enabled: ready && contentSubtitleId !== undefined,
	});
	const cues = useMemo(() => parseSubtitleTrack(subtitlesQuery.data ?? ""), [subtitlesQuery.data]);
	const { refetch: refetchSubtitles } = subtitlesQuery;
	const retrySubtitles = useCallback((): void => {
		detach(refetchSubtitles());
	}, [refetchSubtitles]);

	const subtitlesVisible = subtitlesVisibleFor(subtitleOverride, subtitlesEnabled);
	return {
		cues: subtitlesVisible ? cues : NO_CUES,
		subtitlesLoadFailed: subtitlesVisible && contentSubtitleId !== undefined && subtitlesQuery.isError,
		retrySubtitles,
		subtitlesVisible,
		activeSubtitleId,
	};
}
