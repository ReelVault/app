import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { endPlayback } from "@/common/features/player/playback-invalidations";
import { SEEK_STEP_SECONDS, textSubtitles } from "@/common/features/player/player-logic";
import type { usePlayerScreen } from "@/common/features/player/use-player-screen";
import { t } from "@/common/i18n/messages";
import { backOr } from "@/common/lib/back-or";
import { detach } from "@/common/lib/detach";
import { activateFocusId, runRemoteCommand } from "./tv-player-dispatch";
import {
	controlDefaultFocus,
	controlFocusRows,
	moveFocus,
	optionFocusId,
	pickerFocusRows,
	resolveFocus,
	TV_FOCUS,
} from "./tv-player-focus";
import { pickerPanelFor, type TvPickerKind } from "./tv-player-options";
import { decideTvRemoteCommand } from "./tv-player-remote";
import { useTvControlsVisibility } from "./use-tv-controls-visibility";
import { useTvPlaybackCommands } from "./use-tv-playback-commands";
import { useTvBackPress, useTvRemoteKeys } from "./use-tv-player-input";
import { useTvSeek } from "./use-tv-seek";
import { useTvSkipPrompts } from "./use-tv-skip-prompts";

type Player = ReturnType<typeof usePlayerScreen>;

function useEndHandler(player: Player, onEnded: () => void) {
	const queryClient = useQueryClient();
	const { router, playback, nextEpisode, autoplayNext, shownDuration, readCurrentSeconds, setEnded, setPaused, completePlayback } = player;
	return useCallback(() => {
		detach(
			endPlayback({
				client: queryClient,
				metadataId: playback.mediaFile?.metadataId,
				shownDuration,
				currentSeconds: readCurrentSeconds(),
				setEnded,
				setPaused,
				onEnd: onEnded,
				completePlayback,
				autoplayNext,
				nextEpisode,
				playNext: () => {
					if (nextEpisode !== null) router.replace(`/player/${nextEpisode.mediaFileId}`);
				},
			}),
		);
	}, [
		autoplayNext,
		completePlayback,
		nextEpisode,
		onEnded,
		playback.mediaFile?.metadataId,
		queryClient,
		readCurrentSeconds,
		router,
		setEnded,
		setPaused,
		shownDuration,
	]);
}

function useFocusModel(
	player: Player,
	picker: TvPickerKind | null,
	focusedId: string | null,
	controlsShown: boolean,
	onClosePicker: () => void,
) {
	const { playback, ended, nextEpisode } = player;
	const prompts = useTvSkipPrompts(player);
	const pickerContent = picker === null ? null : pickerPanelFor(picker, playback, onClosePicker);
	const optionIds = pickerContent === null ? [] : pickerContent.options.map((option) => optionFocusId(option.key));
	const selectedKey = pickerContent?.options.find((option) => option.selected)?.key;
	const controlRows = controlFocusRows({
		ended,
		hasNext: nextEpisode !== null,
		showSubtitles: textSubtitles(playback.subtitles).length > 0,
		showAudio: (playback.mediaFile?.audioStreams ?? []).length > 1,
		skipVisible: prompts.skipVisible,
		promptNextVisible: prompts.nextVisible,
	});
	const focusRows = pickerContent === null ? controlRows : pickerFocusRows(optionIds);
	const pickerFallback = optionFocusId(selectedKey ?? pickerContent?.options.at(0)?.key ?? "");
	const focusFallback = pickerContent === null ? controlDefaultFocus(ended) : pickerFallback;
	const active = controlsShown || pickerContent !== null;
	const effectiveFocus = active ? resolveFocus(focusRows, focusedId, focusFallback) : null;
	return { prompts, pickerContent, focusRows, effectiveFocus };
}

export function useTvPlayerController(player: Player, onRetry: () => void) {
	const { router, playback, paused, setPaused, ended, engineError, nextEpisode, flushProgress, pausedRef, finishAndClose } = player;
	const { setPlaybackPaused, syncHeartbeat } = playback;
	const [picker, setPicker] = useState<TvPickerKind | null>(null);
	const [focusedId, setFocusedId] = useState<string | null>(null);
	const leavingRef = useRef(false);
	const {
		visible: visibleControls,
		reveal: revealControls,
		hide: hideControls,
	} = useTvControlsVisibility(paused || ended || picker !== null);
	const controlsShown = visibleControls && picker === null;
	const { seekToastStore, previewSeconds, seekBy, releaseSeek } = useTvSeek({
		applySeek: player.applySeek,
		readCurrentSeconds: player.readCurrentSeconds,
		shownDuration: player.shownDuration,
		clock: player.clock,
	});

	const showControls = useCallback((): void => {
		if (!visibleControls) setFocusedId(null);
		revealControls();
	}, [revealControls, visibleControls]);

	const closePicker = useCallback((): void => {
		setPicker(null);
		showControls();
	}, [showControls]);

	const handleEnd = useEndHandler(
		player,
		useCallback(() => {
			setFocusedId(null);
			revealControls();
		}, [revealControls]),
	);

	const { prompts, pickerContent, focusRows, effectiveFocus } = useFocusModel(player, picker, focusedId, controlsShown, closePicker);

	const setPlayback = useCallback(
		(next: boolean): void => {
			if (ended) return;
			pausedRef.current = next;
			setPaused(next);
			setPlaybackPaused(next);
			syncHeartbeat();
			if (next) flushProgress();
		},
		[ended, flushProgress, pausedRef, setPaused, setPlaybackPaused, syncHeartbeat],
	);

	const togglePause = useCallback((): void => {
		setPlayback(!pausedRef.current);
		showControls();
	}, [pausedRef, setPlayback, showControls]);

	const stopPlayback = useCallback((): void => {
		if (leavingRef.current) return;
		leavingRef.current = true;
		setPlayback(true);
		backOr(router, "/(main)/home");
	}, [router, setPlayback]);

	useTvPlaybackCommands({
		sessionId: ended ? undefined : playback.session?.sessionId,
		setPlayback,
		stopPlayback,
		applySeek: player.applySeek,
		readCurrentSeconds: player.readCurrentSeconds,
		videoRef: player.videoRef,
	});

	const activateFocus = useCallback(
		(id: string | null): void => {
			if (id === null) return;
			activateFocusId(id, {
				togglePause,
				seekBack: () => seekBy(-SEEK_STEP_SECONDS),
				seekForward: () => seekBy(SEEK_STEP_SECONDS),
				openSubtitles: () => setPicker("subtitles"),
				openAudio: () => setPicker("audio"),
				playNext: prompts.playNext,
				skip: () => {
					prompts.skipActiveMarker();
				},
				endPrimary: nextEpisode === null ? onRetry : prompts.playNext,
				endBack: finishAndClose,
				selectOption: (optionId) => {
					pickerContent?.options.find((option) => optionFocusId(option.key) === optionId)?.onSelect();
				},
			});
		},
		[finishAndClose, nextEpisode, onRetry, pickerContent, prompts, seekBy, togglePause],
	);

	const playerReady = playback.error === undefined && engineError === undefined && playback.session !== undefined;

	const handleRemoteKey = useCallback(
		(eventType: string): void => {
			if (!playerReady) return;
			const command = decideTvRemoteCommand(eventType, {
				controlsVisible: controlsShown,
				panelOpen: picker !== null,
				focusedId: effectiveFocus,
				promptAvailable: prompts.skipVisible || prompts.nextVisible,
			});
			runRemoteCommand(command, {
				move: (direction) => setFocusedId(moveFocus(focusRows, effectiveFocus, direction)),
				seek: (deltaSeconds) => {
					// Seeking with the controls hidden brings up the bar, so the target is visible while the key is held.
					if (!controlsShown) {
						revealControls();
						setFocusedId(TV_FOCUS.bar);
					}
					seekBy(deltaSeconds);
				},
				togglePause,
				setPlayback,
				activatePrompt: prompts.activatePrompt,
				activateFocus: () => activateFocus(effectiveFocus),
				reveal: showControls,
			});
			if (command.kind !== "reveal" && controlsShown) revealControls();
		},
		[
			activateFocus,
			controlsShown,
			effectiveFocus,
			focusRows,
			picker,
			playerReady,
			prompts,
			revealControls,
			seekBy,
			setPlayback,
			showControls,
			togglePause,
		],
	);

	useTvRemoteKeys(handleRemoteKey, releaseSeek);

	// On the failure screen there are no controls to hide, so the first back must leave the player.
	const failure = playback.error ?? engineError;
	useTvBackPress(() => {
		if (picker !== null) {
			closePicker();
			return true;
		}
		if (visibleControls) {
			hideControls();
			return true;
		}
		if (leavingRef.current) return true;
		leavingRef.current = true;
		backOr(router, "/(main)/home");
		return true;
	}, failure === undefined);

	const episode = playback.episode;
	const episodeLabel = episode === undefined ? null : t().detailsEpisodeLabel(episode.episodeNumber, episode.title);

	return {
		controlsShown,
		effectiveFocus,
		pickerContent,
		seekToastStore,
		previewSeconds,
		skipVisible: prompts.skipVisible,
		nextVisible: prompts.nextVisible,
		handleEnd,
		mediaTitle: playback.title ?? null,
		episodeLabel,
		showSubtitles: textSubtitles(playback.subtitles).length > 0,
		showAudio: (playback.mediaFile?.audioStreams ?? []).length > 1,
	};
}
