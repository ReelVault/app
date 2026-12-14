const SCHEME_REGEX = /^https?:\/\//i;
const WHITESPACE_REGEX = /\s/;
const OCTET_REGEX = /^\d{1,3}$/;
const AUTHORITY_END_REGEX = /[/?#]/;

function hostOf(value: string): string {
	const authority = value.split(AUTHORITY_END_REGEX, 1)[0] ?? "";
	if (authority.startsWith("[")) {
		const end = authority.indexOf("]");
		return end === -1 ? authority : authority.slice(0, end + 1);
	}
	if (authority === "::1") return authority;
	const colon = authority.lastIndexOf(":");
	return colon === -1 ? authority : authority.slice(0, colon);
}

function isLocalHost(value: string): boolean {
	const host = hostOf(value).toLowerCase();
	if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]") return true;
	if (host.endsWith(".local")) return true;
	const parts = host.split(".");
	if (parts.length !== 4 || !parts.every((part) => OCTET_REGEX.test(part) && Number(part) <= 255)) return false;
	const [first, second] = parts.map(Number);
	return (
		first === 10 ||
		(first === 192 && second === 168) ||
		(first === 172 && second >= 16 && second <= 31) ||
		(first === 169 && second === 254)
	);
}

/** True when the server is gone from the saved list — the only proof a removal really happened. */
export function serverWasRemoved(servers: ReadonlyArray<{ id: string }>, serverId: string): boolean {
	return !servers.some((server) => server.id === serverId);
}

export function serverHost(value: string | undefined): string {
	if (value === undefined || value.length === 0) return "—";
	try {
		const host = new URL(value).host;
		return host.length === 0 ? "—" : host;
	} catch {
		return "—";
	}
}

export function normalizeServerUrl(input: string): string | undefined {
	const trimmed = input.trim();
	if (trimmed.length === 0) return undefined;
	const hasScheme = SCHEME_REGEX.test(trimmed);
	if (!hasScheme && trimmed.includes("://")) return undefined;
	const candidate = hasScheme ? trimmed : `${isLocalHost(trimmed) ? "http" : "https"}://${trimmed}`;
	try {
		const url = new URL(candidate);
		if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
		if (url.hostname.length === 0 || WHITESPACE_REGEX.test(url.hostname)) return undefined;
		return url.origin;
	} catch {
		return undefined;
	}
}
