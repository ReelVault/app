import type { MediaChapter } from "@reelvault/sdk/common";
import ListVideo from "lucide-react-native/icons/list-video";
import type { ReactNode } from "react";
import { useState } from "react";

import { type PlaybackClock, usePlaybackDerived } from "@/common/features/player/playback-clock";
import { findChapterIndex, formatTime } from "@/common/features/player/player-logic";
import { t } from "@/common/i18n/messages";
import { useTheme } from "@/common/lib/theme-context";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { OptionSheet } from "@/platforms/phone/ui/option-sheet";
import { iconSize } from "@/platforms/phone/ui/tokens";

import { playerStyles } from "./player-styles";

interface ChaptersSheetProps {
	chapters: MediaChapter[];
	clock: PlaybackClock;
	streamStartTime: number;
	onSelect: (seconds: number) => void;
	onClose: () => void;
}

function ChaptersSheet({ chapters, clock, streamStartTime, onSelect, onClose }: ChaptersSheetProps): ReactNode {
	const currentIndex = usePlaybackDerived(clock, () => findChapterIndex(chapters, streamStartTime + clock.getPosition()));
	return (
		<OptionSheet
			title={t().playerChapters()}
			onClose={onClose}
			initialIndex={currentIndex >= 0 ? currentIndex : undefined}
			options={chapters.map((chapter, position) => ({
				key: chapter.id,
				label: chapter.title ?? t().playerChapterNo(position + 1),
				detail: formatTime(chapter.startSeconds),
				selected: position === currentIndex,
				onPress: () => onSelect(chapter.startSeconds),
			}))}
		/>
	);
}

interface ChaptersControlProps {
	chapters: MediaChapter[];
	clock: PlaybackClock;
	streamStartTime: number;
	onSeek: (seconds: number) => void;
	onSheetOpenChange?: (open: boolean) => void;
}

export function ChaptersControl({ chapters, clock, streamStartTime, onSeek, onSheetOpenChange }: ChaptersControlProps): ReactNode {
	const { colors } = useTheme();
	const [sheetOpen, setSheetOpen] = useState(false);
	const setOpen = (open: boolean): void => {
		setSheetOpen(open);
		onSheetOpenChange?.(open);
	};
	if (chapters.length === 0) return null;
	return (
		<>
			<AppButton
				label={t().playerChapters()}
				variant="ghost"
				icon={<ListVideo size={iconSize.md} color={colors.textPrimary} />}
				style={playerStyles.iconButton}
				onPress={() => setOpen(true)}
			/>
			{sheetOpen ? (
				<ChaptersSheet
					chapters={chapters}
					clock={clock}
					streamStartTime={streamStartTime}
					onSelect={(seconds) => {
						onSeek(seconds);
						setOpen(false);
					}}
					onClose={() => setOpen(false)}
				/>
			) : null}
		</>
	);
}
