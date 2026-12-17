import { allowsInsecureDevHttp, isLocalNetworkHostName } from "./local-network";

const SCHEME_REGEX = /^https?:\/\//i;
const WHITESPACE_REGEX = /\s/;
const AUTHORITY_END_REGEX = /[/?#]/;

type ServerUrlProblem = "invalid" | "insecure_http";

type ServerUrlInspection = { url: string } | { problem: ServerUrlProblem };

interface ServerUrlOptions {
	allowPublicCleartext?: boolean | undefined;
}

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
	return isLocalNetworkHostName(hostOf(value));
}

function allowPublicCleartext(options: ServerUrlOptions | undefined): boolean {
	return options?.allowPublicCleartext ?? allowsInsecureDevHttp();
}

export function inspectServerUrl(input: string, options?: ServerUrlOptions): ServerUrlInspection {
	const trimmed = input.trim();
	if (trimmed.length === 0) return { problem: "invalid" };
	const hasScheme = SCHEME_REGEX.test(trimmed);
	if (!hasScheme && trimmed.includes("://")) return { problem: "invalid" };
	const candidate = hasScheme ? trimmed : `${isLocalHost(trimmed) ? "http" : "https"}://${trimmed}`;
	try {
		const url = new URL(candidate);
		if (url.protocol !== "http:" && url.protocol !== "https:") return { problem: "invalid" };
		if (url.hostname.length === 0 || WHITESPACE_REGEX.test(url.hostname)) return { problem: "invalid" };
		if (url.protocol === "http:" && !isLocalNetworkHostName(url.hostname) && !allowPublicCleartext(options)) {
			return { problem: "insecure_http" };
		}
		return { url: url.origin };
	} catch {
		return { problem: "invalid" };
	}
}

export function normalizeServerUrl(input: string, options?: ServerUrlOptions): string | undefined {
	const result = inspectServerUrl(input, options);
	return "url" in result ? result.url : undefined;
}

export function isInsecureHttpUrl(value: string, options?: ServerUrlOptions): boolean {
	try {
		const url = new URL(value);
		if (url.protocol !== "http:") return false;
		return !(isLocalNetworkHostName(url.hostname) || allowPublicCleartext(options));
	} catch {
		return false;
	}
}

export function serverAddressUsesCleartext(input: string): boolean {
	const result = inspectServerUrl(input);
	if ("url" in result) return result.url.startsWith("http://");
	return result.problem === "insecure_http";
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
