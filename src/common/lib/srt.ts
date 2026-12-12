export interface SubtitleCue {
	startMs: number;
	endMs: number;
	text: string;
}

const HTML_TAG_REGEX = /<\/?[^>]+>/g;

// Matches the code points removed by String.prototype.trim and matched by \s.
function isSpaceCode(code: number): boolean {
	return (
		code === 0x20 ||
		(code >= 0x09 && code <= 0x0d) ||
		code === 0xa0 ||
		code === 0x1680 ||
		(code >= 0x2000 && code <= 0x200a) ||
		code === 0x2028 ||
		code === 0x2029 ||
		code === 0x202f ||
		code === 0x205f ||
		code === 0x3000 ||
		code === 0xfeff
	);
}

// 1-3 fractional digits scaled to milliseconds, mirroring padEnd(3, "0").
function parseFracMillis(content: string, start: number, end: number): number | undefined {
	let frac = 0;
	let fracCount = 0;
	let index = start;
	while (index < end) {
		const code = content.charCodeAt(index);
		if (code < 48 || code > 57) break;
		frac = frac * 10 + (code - 48);
		fracCount += 1;
		index += 1;
	}
	if (fracCount === 0 || fracCount > 3 || index !== end) return undefined;
	if (fracCount === 3) return frac;
	if (fracCount === 2) return frac * 10;
	return frac * 100;
}

// Parses the exact token in content[start..end): hours:minutes:seconds[.]{1,3}
// or the short minutes:seconds form. Undefined when the token does not match
// in full, mirroring the anchored regexes this replaces.
function parseTimestamp(content: string, start: number, end: number): number | undefined {
	let index = start;
	let first = 0;
	let firstCount = 0;
	while (index < end) {
		const code = content.charCodeAt(index);
		if (code < 48 || code > 57) break;
		first = first * 10 + (code - 48);
		firstCount += 1;
		index += 1;
	}
	if (firstCount === 0 || index >= end || content.charCodeAt(index) !== 58) return undefined;
	index += 1;
	let second = 0;
	let secondCount = 0;
	while (index < end) {
		const code = content.charCodeAt(index);
		if (code < 48 || code > 57) break;
		second = second * 10 + (code - 48);
		secondCount += 1;
		index += 1;
	}
	if (secondCount === 0 || secondCount > 2 || index >= end) return undefined;
	let hours = first;
	let minutes = second;
	let seconds = second;
	const marker = content.charCodeAt(index);
	if (marker === 58) {
		index += 1;
		let third = 0;
		let thirdCount = 0;
		while (index < end) {
			const code = content.charCodeAt(index);
			if (code < 48 || code > 57) break;
			third = third * 10 + (code - 48);
			thirdCount += 1;
			index += 1;
		}
		if (thirdCount === 0 || thirdCount > 2 || index >= end) return undefined;
		seconds = third;
		const fracMarker = content.charCodeAt(index);
		if (fracMarker !== 46 && fracMarker !== 44) return undefined;
		index += 1;
	} else if (marker === 46 || marker === 44) {
		if (firstCount > 2) return undefined;
		hours = 0;
		minutes = first;
		index += 1;
	} else {
		return undefined;
	}
	const millis = parseFracMillis(content, index, end);
	if (millis === undefined) return undefined;
	return hours * 3_600_000 + minutes * 60_000 + seconds * 1000 + millis;
}

function isBlankLine(content: string, start: number, end: number): boolean {
	for (let index = start; index < end; index += 1) {
		if (!isSpaceCode(content.charCodeAt(index))) return false;
	}
	return true;
}

// Start token is everything before the arrow, trimmed; end token is the first
// whitespace-delimited token after it.
function parseSeparatorLine(
	content: string,
	lineStart: number,
	lineEnd: number,
	arrowIndex: number,
): { startMs: number; endMs: number } | undefined {
	let tokenStart = lineStart;
	while (tokenStart < arrowIndex && isSpaceCode(content.charCodeAt(tokenStart))) tokenStart += 1;
	let tokenEnd = arrowIndex;
	while (tokenEnd > tokenStart && isSpaceCode(content.charCodeAt(tokenEnd - 1))) tokenEnd -= 1;
	const startMs = parseTimestamp(content, tokenStart, tokenEnd);
	let endTokenStart = arrowIndex + 3;
	while (endTokenStart < lineEnd && isSpaceCode(content.charCodeAt(endTokenStart))) endTokenStart += 1;
	let endTokenEnd = endTokenStart;
	while (endTokenEnd < lineEnd && !isSpaceCode(content.charCodeAt(endTokenEnd))) endTokenEnd += 1;
	const endMs = parseTimestamp(content, endTokenStart, endTokenEnd);
	if (startMs === undefined || endMs === undefined) return undefined;
	return { startMs, endMs };
}

export function parseSubtitleTrack(content: string): SubtitleCue[] {
	const cues: SubtitleCue[] = [];
	let separatorSeen = false;
	let hasPending = false;
	let pendingStartMs = 0;
	let pendingEndMs = 0;
	let text = "";
	let hasText = false;

	const flush = (): void => {
		if (!hasPending) return;
		let value = text;
		const startMs = pendingStartMs;
		const endMs = pendingEndMs;
		text = "";
		hasText = false;
		hasPending = false;
		if (value.includes("<")) value = value.replace(HTML_TAG_REGEX, "");
		value = value.trim();
		if (value.length > 0) cues.push({ startMs, endMs, text: value });
	};

	let lineStart = 0;
	const length = content.length;
	while (lineStart < length) {
		const newlineIndex = content.indexOf("\n", lineStart);
		const rawLineEnd = newlineIndex === -1 ? length : newlineIndex;
		// A CR immediately before the LF belongs to the CRLF terminator, not the line.
		const lineEnd = newlineIndex > lineStart && content.charCodeAt(newlineIndex - 1) === 13 ? newlineIndex - 1 : rawLineEnd;
		const nextLineStart = newlineIndex === -1 ? length : newlineIndex + 1;
		if (lineEnd === lineStart) {
			flush();
			separatorSeen = false;
		} else if (!separatorSeen) {
			const arrowIndex = content.indexOf("-->", lineStart);
			if (arrowIndex !== -1 && arrowIndex + 3 <= lineEnd) {
				separatorSeen = true;
				const times = parseSeparatorLine(content, lineStart, lineEnd, arrowIndex);
				if (times !== undefined) {
					pendingStartMs = times.startMs;
					pendingEndMs = times.endMs;
					hasPending = true;
					text = "";
					hasText = false;
				}
			}
		} else if (hasPending && !isBlankLine(content, lineStart, lineEnd)) {
			const line = content.slice(lineStart, lineEnd);
			text = hasText ? `${text}\n${line}` : line;
			hasText = true;
		}
		lineStart = nextLineStart;
	}
	flush();
	let ordered = true;
	for (let index = 1; index < cues.length; index++) {
		if (cues[index - 1].startMs > cues[index].startMs) {
			ordered = false;
			break;
		}
	}
	return ordered ? cues : cues.toSorted((a, b) => a.startMs - b.startMs);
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
