export interface TvEmptyAction {
	label: string;
	onPress: () => void;
}

/** An empty TV grid still needs a focusable stop for the D-pad; retry is the fallback when none is given. */
export function resolveTvEmptyAction(
	provided: TvEmptyAction | undefined,
	onRetry: (() => void) | undefined,
	retryLabel: string,
): TvEmptyAction | undefined {
	if (provided !== undefined) return provided;
	if (onRetry === undefined) return undefined;
	return { label: retryLabel, onPress: onRetry };
}
