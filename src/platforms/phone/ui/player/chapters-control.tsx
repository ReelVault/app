import type { MediaChapter } from "@reelvault/sdk/common";
import ListVideo from "lucide-react-native/icons/list-video";
import type { ReactNode } from "react";
import { useState } from "react";
import { findChapterIndex, formatTime } from "@/common/features/player/player-logic";
import { t } from "@/common/i18n/messages";
import { iconSize } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { OptionSheet } from "@/platforms/phone/ui/option-sheet";
import { playerStyles } from "./player-styles";

interface ChaptersSheetProps {
	chapters: MediaChapter[];
	currentSeconds: number;
	onSelect: (seconds: number) => void;
	onClose: () => void;
}

function ChaptersSheet({ chapters, currentSeconds, onSelect, onClose }: ChaptersSheetProps): ReactNode {
	const currentIndex = findChapterIndex(chapters, currentSeconds);
	return (
		<OptionSheet
			title={t().playerChapters()}
			onClose={onClose}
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
	readCurrentSeconds: () => number;
	onSeek: (seconds: number) => void;
}

export function ChaptersControl({ chapters, readCurrentSeconds, onSeek }: ChaptersControlProps): ReactNode {
	const { colors } = useTheme();
	const [sheetSeconds, setSheetSeconds] = useState<number | null>(null);
	if (chapters.length === 0) return null;
	return (
		<>
			<AppButton
				label={t().playerChapters()}
				variant="ghost"
				icon={<ListVideo size={iconSize.md} color={colors.textPrimary} />}
				style={playerStyles.iconButton}
				onPress={() => setSheetSeconds(readCurrentSeconds())}
			/>
			{sheetSeconds !== null ? (
				<ChaptersSheet
					chapters={chapters}
					currentSeconds={sheetSeconds}
					onSelect={(seconds) => {
						onSeek(seconds);
						setSheetSeconds(null);
					}}
					onClose={() => setSheetSeconds(null)}
				/>
			) : null}
		</>
	);
}
