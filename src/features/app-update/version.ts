const VERSION_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)$/;

function parseVersion(raw: string): readonly [number, number, number] | undefined {
	const match = VERSION_PATTERN.exec(raw.trim());
	if (match === null) return undefined;
	return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function isNewerVersion(candidate: string, installed: string): boolean {
	const next = parseVersion(candidate);
	const current = parseVersion(installed);
	if (next === undefined || current === undefined) return false;
	const [nextMajor, nextMinor, nextPatch] = next;
	const [currentMajor, currentMinor, currentPatch] = current;
	if (nextMajor !== currentMajor) return nextMajor > currentMajor;
	if (nextMinor !== currentMinor) return nextMinor > currentMinor;
	return nextPatch > currentPatch;
}
