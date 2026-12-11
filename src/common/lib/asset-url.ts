const PROTOCOL_REGEX = /^https?:\/\//i;
const TRAILING_SLASH_REGEX = /\/+$/;

export function resolveAssetUrl(serverUrl: string | undefined, assetUrl: string | null | undefined): string | undefined {
	if (!assetUrl) return undefined;
	if (PROTOCOL_REGEX.test(assetUrl)) return assetUrl;
	if (!serverUrl) return undefined;
	const base = serverUrl.replace(TRAILING_SLASH_REGEX, "");
	return assetUrl.startsWith("/") ? `${base}${assetUrl}` : `${base}/${assetUrl}`;
}
