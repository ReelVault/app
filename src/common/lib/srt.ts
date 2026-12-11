export interface SubtitleCue {
	startMs: number;
	endMs: number;
	text: string;
}

const TIMESTAMP_REGEX = /^(\d+):(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/;
const SHORT_TIMESTAMP_REGEX = /^\d{1,2}:\d{1,2}[.,]/;
const CRLF_REGEX = /\r\n/g;
const BLOCK_SPLIT_REGEX = /\n{2,}/;
const HTML_TAG_REGEX = /<\/?[^>]+>/g;
const WHITESPACE_SPLIT_REGEX = /\s+/;
const LINE_SPLIT_REGEX = /\n/;

function parseTimestamp(value: string): number | undefined {
	const normalized = value.trim();
	const withHours = SHORT_TIMESTAMP_REGEX.test(normalized) ? `00:${normalized}` : normalized;
	const match = TIMESTAMP_REGEX.exec(withHours);
	if (!match) return undefined;
	const hours = Number.parseInt(match[1], 10);
	const minutes = Number.parseInt(match[2], 10);
	const seconds = Number.parseInt(match[3], 10);
	const millis = Number.parseInt(match[4].padEnd(3, "0"), 10);
	return hours * 3_600_000 + minutes * 60_000 + seconds * 1000 + millis;
}

export function parseSubtitleTrack(content: string): SubtitleCue[] {
	const cues: SubtitleCue[] = [];
	const normalized = content.includes("\r") ? content.replace(CRLF_REGEX, "\n") : content;
	const blocks = normalized.trim().split(BLOCK_SPLIT_REGEX);
	for (const block of blocks) {
		const lines = block.split(LINE_SPLIT_REGEX);
		let separatorIndex = -1;
		for (let index = 0; index < lines.length; index++) {
			const line = lines[index];
			if (line.trim().length === 0) continue;
			if (line.includes("-->")) {
				separatorIndex = index;
				break;
			}
		}
		if (separatorIndex < 0) continue;
		const separator = lines[separatorIndex];
		const arrowIndex = separator.indexOf("-->");
		const startMs = parseTimestamp(separator.slice(0, arrowIndex));
		const endMs = parseTimestamp(
			separator
				.slice(arrowIndex + 3)
				.trim()
				.split(WHITESPACE_SPLIT_REGEX)[0],
		);
		if (startMs === undefined || endMs === undefined) continue;
		let text = "";
		for (let index = separatorIndex + 1; index < lines.length; index++) {
			const line = lines[index];
			if (line.trim().length === 0) continue;
			text = text.length === 0 ? line : `${text}\n${line}`;
		}
		if (text.includes("<")) text = text.replace(HTML_TAG_REGEX, "");
		text = text.trim();
		if (text.length === 0) continue;
		cues.push({ startMs, endMs, text });
	}
	let ordered = true;
	for (let index = 1; index < cues.length; index++) {
		if (cues[index - 1].startMs > cues[index].startMs) {
			ordered = false;
			break;
		}
	}
	return ordered ? cues : cues.sort((a, b) => a.startMs - b.startMs);
}

// Cues may overlap (SDH, translated tracks), so after finding the last cue that has started we also look back a few.
const OVERLAP_LOOKBACK = 8;

export function findCueAt(cues: readonly SubtitleCue[], positionMs: number): SubtitleCue | undefined {
	let low = 0;
	let high = cues.length;
	while (low < high) {
		const mid = Math.floor((low + high) / 2);
		if (cues[mid].startMs <= positionMs) low = mid + 1;
		else high = mid;
	}
	const lastStarted = low - 1;
	for (let index = lastStarted; index >= 0 && index > lastStarted - OVERLAP_LOOKBACK; index -= 1) {
		if (positionMs < cues[index].endMs) return cues[index];
	}
	return undefined;
}
