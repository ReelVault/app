export const TV_FOCUS = {
	skip: "prompt-skip",
	promptNext: "prompt-next",
	endPrimary: "end-primary",
	endBack: "end-back",
	bar: "bar",
	play: "play",
	seekBack: "seek-back",
	seekForward: "seek-forward",
	subtitles: "subtitles",
	audio: "audio",
	nextEpisode: "next-episode",
} as const;

export type TvFocusDirection = "up" | "down" | "left" | "right";

export type TvFocusRows = ReadonlyArray<readonly string[]>;

export interface TvControlFocusInput {
	ended: boolean;
	hasNext: boolean;
	showSubtitles: boolean;
	showAudio: boolean;
	skipVisible: boolean;
	promptNextVisible: boolean;
}

export interface PickerFocusOption {
	key: string;
	selected: boolean;
	disabled?: boolean;
}

export function optionFocusId(key: string): string {
	return `option:${key}`;
}

export function pickerFocusableIds(options: readonly PickerFocusOption[]): string[] {
	return options.filter((option) => !option.disabled).map((option) => optionFocusId(option.key));
}

export function pickerDefaultFocus(options: readonly PickerFocusOption[]): string | null {
	const focusable = options.filter((option) => !option.disabled);
	const key = focusable.find((option) => option.selected)?.key ?? focusable.at(0)?.key;
	return key === undefined ? null : optionFocusId(key);
}

export function pickerRowAccessibilityState(selected: boolean, disabled: boolean): { selected: boolean; disabled: boolean } {
	return { selected, disabled };
}

export function controlDefaultFocus(ended: boolean) {
	return ended ? TV_FOCUS.endPrimary : TV_FOCUS.play;
}

export function controlFocusRows(input: TvControlFocusInput): TvFocusRows {
	const rows: string[][] = [];
	if (input.ended) rows.push([TV_FOCUS.endPrimary, TV_FOCUS.endBack]);
	const prompts: string[] = [];
	if (input.skipVisible) prompts.push(TV_FOCUS.skip);
	if (input.promptNextVisible) prompts.push(TV_FOCUS.promptNext);
	if (prompts.length > 0) rows.push(prompts);
	rows.push([TV_FOCUS.bar]);
	const buttons: string[] = [];
	if (!input.ended) buttons.push(TV_FOCUS.play, TV_FOCUS.seekBack, TV_FOCUS.seekForward);
	if (input.showSubtitles) buttons.push(TV_FOCUS.subtitles);
	if (input.showAudio) buttons.push(TV_FOCUS.audio);
	if (input.hasNext && !input.ended) buttons.push(TV_FOCUS.nextEpisode);
	if (buttons.length > 0) rows.push(buttons);
	return rows;
}

export function pickerFocusRows(optionIds: readonly string[]): TvFocusRows {
	return optionIds.map((id) => [id]);
}

export function resolveFocus(rows: TvFocusRows, focusedId: string | null, fallbackId: string): string | null {
	const ids = rows.flat();
	if (focusedId !== null && ids.includes(focusedId)) return focusedId;
	if (ids.includes(fallbackId)) return fallbackId;
	return ids[0] ?? null;
}

function locate(rows: TvFocusRows, id: string): { row: number; col: number } | null {
	for (const [row, items] of rows.entries()) {
		const col = items.indexOf(id);
		if (col !== -1) return { row, col };
	}
	return null;
}

export function moveFocus(rows: TvFocusRows, focusedId: string | null, direction: TvFocusDirection): string | null {
	const position = focusedId === null ? null : locate(rows, focusedId);
	if (focusedId === null || position === null) return rows.at(0)?.at(0) ?? null;
	if (direction === "left" || direction === "right") {
		const items = rows[position.row] ?? [];
		const step = direction === "left" ? -1 : 1;
		const col = Math.min(Math.max(position.col + step, 0), items.length - 1);
		return items[col] ?? focusedId;
	}
	// The range guard keeps `at()` from wrapping: `at(-1)` is the last row, so UP from the
	// top row would jump to the bottom one while DOWN from the last row stays.
	const targetIndex = position.row + (direction === "up" ? -1 : 1);
	if (targetIndex < 0) return focusedId;
	const targetRow = rows.at(targetIndex);
	if (targetRow === undefined || targetRow.length === 0) return focusedId;
	return targetRow[Math.min(position.col, targetRow.length - 1)] ?? focusedId;
}
