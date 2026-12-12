const PROTOCOL_REGEX = /^https?:\/\//i;
const TRAILING_SLASH_REGEX = /\/+$/;

let cachedInput: string | undefined;
let cachedBase = "";

export function resolveAssetUrl(serverUrl: string | undefined, assetUrl: string | null | undefined): string | undefined {
	if (!assetUrl) return undefined;
	if (PROTOCOL_REGEX.test(assetUrl)) return assetUrl;
	if (!serverUrl) return undefined;
	if (cachedInput !== serverUrl) {
		cachedInput = serverUrl;
		cachedBase = serverUrl.replace(TRAILING_SLASH_REGEX, "");
	}
	return assetUrl.startsWith("/") ? `${cachedBase}${assetUrl}` : `${cachedBase}/${assetUrl}`;
}
