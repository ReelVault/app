const TRAILING_SLASHES = /\/+$/;

function hasUnsafeCharacters(value: string): boolean {
	if (value.includes("\\")) return true;
	for (let index = 0; index < value.length; index += 1) {
		const code = value.charCodeAt(index);
		if (code <= 0x20 || code === 0x7f) return true;
	}
	return false;
}

/** Accepts only plain HTTPS URLs: no credentials, whitespace, control characters or backslashes. */
export function safeExternalUrl(value: string): string | undefined {
	if (value.length === 0 || hasUnsafeCharacters(value)) return undefined;
	try {
		const url = new URL(value);
		if (url.protocol !== "https:" || url.hostname.length === 0 || url.username !== "" || url.password !== "") return undefined;
		return value;
	} catch {
		return undefined;
	}
}

/** Root-relative announcement links stay on the server; absolute links must be safe HTTPS URLs. */
export function resolveAnnouncementUrl(link: string | undefined, serverUrl: string | undefined): string | undefined {
	if (link === undefined || link.length === 0 || hasUnsafeCharacters(link)) return undefined;
	if (link.startsWith("/")) {
		if (link.startsWith("//") || serverUrl === undefined || serverUrl.length === 0) return undefined;
		return `${serverUrl.replace(TRAILING_SLASHES, "")}${link}`;
	}
	return safeExternalUrl(link);
}
