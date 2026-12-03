const SESSION_COOKIE_PATTERN = /^(?:__Secure-)?better-auth\.session_token$/;
const ALLOWED_COOKIE_PATTERNS: readonly RegExp[] = [SESSION_COOKIE_PATTERN, /^current_profile_id$/, /^profile_unlock$/];
const MULTI_COOKIE_SPLIT_REGEX = /,(?=\s*[-\w.]+=)/;
const INTEGER_REGEX = /^-?\d+$/;

export type CookieJar = Map<string, string>;

export interface ParsedSetCookie {
	name: string;
	value: string;
	expired: boolean;
}

function isAllowedName(name: string): boolean {
	return ALLOWED_COOKIE_PATTERNS.some((pattern) => pattern.test(name));
}

function isExpiredAttribute(attribute: string): boolean {
	const trimmed = attribute.trim();
	const separatorIndex = trimmed.indexOf("=");
	if (separatorIndex <= 0) return false;
	const name = trimmed.slice(0, separatorIndex).trim().toLowerCase();
	const value = trimmed.slice(separatorIndex + 1).trim();
	if (name === "max-age") return INTEGER_REGEX.test(value) && Number.parseInt(value, 10) <= 0;
	if (name === "expires") {
		const expires = new Date(value).getTime();
		return Number.isFinite(expires) && expires <= Date.now();
	}
	return false;
}

export function parseSetCookie(header: string): ParsedSetCookie | undefined {
	const [pair, ...attributes] = header.split(";");
	const separatorIndex = pair.indexOf("=");
	if (separatorIndex <= 0) return undefined;
	const name = pair.slice(0, separatorIndex).trim();
	const value = pair.slice(separatorIndex + 1).trim();
	if (!isAllowedName(name)) return undefined;
	return { name, value, expired: attributes.some((attribute) => isExpiredAttribute(attribute)) };
}

export function mergeSetCookie(jar: CookieJar, header: string): CookieJar {
	const parsed = parseSetCookie(header);
	if (!parsed) return jar;
	const next = new Map(jar);
	if (parsed.expired || parsed.value.length === 0) {
		next.delete(parsed.name);
		return next;
	}
	next.set(parsed.name, parsed.value);
	return next;
}

export function buildCookieHeader(jar: CookieJar): string | undefined {
	if (jar.size === 0) return undefined;
	return Array.from(jar.entries(), ([name, value]) => `${name}=${value}`).join("; ");
}

export function serializeJar(jar: CookieJar): Record<string, string> {
	return Object.fromEntries(jar);
}

export function deserializeJar(record: Record<string, string>): CookieJar {
	return new Map(Object.entries(record));
}

type MaybeSetCookieHeaders = Omit<Headers, "getSetCookie"> & { getSetCookie?: (() => string[]) | undefined };

export function extractSetCookies(headers: Headers): string[] {
	const extended = headers as MaybeSetCookieHeaders;
	const getSetCookie = extended.getSetCookie?.bind(extended);
	if (getSetCookie !== undefined) return getSetCookie();
	const combined = extended.get("set-cookie");
	if (combined === null) return [];
	return combined.split(MULTI_COOKIE_SPLIT_REGEX);
}
