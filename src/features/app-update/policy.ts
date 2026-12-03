const FREE_SPACE_MARGIN_BYTES = 32 * 1024 * 1024;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

export function hasEnoughSpace(availableBytes: number, apkSize: number | undefined): boolean {
	if (apkSize === undefined || apkSize <= 0 || availableBytes <= 0) return true;
	return availableBytes >= apkSize + FREE_SPACE_MARGIN_BYTES;
}

export function isDownloadedFileValid(actualSize: number, expectedSize: number | undefined): boolean {
	if (expectedSize === undefined || expectedSize <= 0) return actualSize > 0;
	return actualSize === expectedSize;
}

export function normalizeSha256Digest(value: string | undefined): string | undefined {
	if (value === undefined) return undefined;
	const normalized = value.trim().toLowerCase();
	if (!normalized.startsWith("sha256:")) return undefined;
	const hash = normalized.slice("sha256:".length);
	return SHA256_PATTERN.test(hash) ? hash : undefined;
}
