const BADGE_OVERFLOW_THRESHOLD = 99;

export function formatUnreadBadge(count: number | undefined): string | undefined {
	if (count === undefined || count <= 0) return undefined;
	return count > BADGE_OVERFLOW_THRESHOLD ? `${BADGE_OVERFLOW_THRESHOLD}+` : String(count);
}
