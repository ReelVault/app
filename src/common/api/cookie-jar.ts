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

export function mergeParsedSetCookie(jar: CookieJar, parsed: ParsedSetCookie): CookieJar {
	const next = new Map(jar);
	if (parsed.expired || parsed.value.length === 0) {
		next.delete(parsed.name);
		return next;
	}
	next.set(parsed.name, parsed.value);
	return next;
}

export function mergeSetCookie(jar: CookieJar, header: string): CookieJar {
	const parsed = parseSetCookie(header);
	if (!parsed) return jar;
	return mergeParsedSetCookie(jar, parsed);
}

export function buildCookieHeader(jar: CookieJar): string | undefined {
	if (jar.size === 0) return undefined;
	return Array.from(jar.entries(), ([name, value]) => `${name}=${value}`).join("; ");
}

export function cookieJarsEqual(left: CookieJar, right: CookieJar): boolean {
	if (left === right) return true;
	if (left.size !== right.size) return false;
	for (const [name, value] of left) {
		if (right.get(name) !== value) return false;
	}
	return true;
}

export function serializeJar(jar: CookieJar): Record<string, string> {
	return Object.fromEntries(jar);
}

function hasForbiddenCookieValueChar(value: string): boolean {
	for (const char of value) {
		const code = char.codePointAt(0) ?? 0;
		if (char === ";" || code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true;
	}
	return false;
}

function isRestorableCookieValue(value: unknown): value is string {
	return typeof value === "string" && value.length > 0 && value.trim() === value && !hasForbiddenCookieValueChar(value);
}

export function deserializeJar(record: unknown): CookieJar {
	// A stored record is untrusted input like a Set-Cookie header: only allowlisted names
	// with values a header cannot break out of may re-enter the jar, otherwise
	// buildCookieHeader would replay them on every request. A missing or malformed
	// record restores as an empty jar instead of throwing on the restore path.
	if (typeof record !== "object" || record === null || Array.isArray(record)) return new Map();
	const jar = new Map<string, string>();
	for (const [name, value] of Object.entries(record)) {
		if (isAllowedName(name) && isRestorableCookieValue(value)) jar.set(name, value);
	}
	return jar;
}

export function extractSetCookies(headers: Headers): string[] {
	if (typeof headers.getSetCookie === "function") return headers.getSetCookie();
	const combined = headers.get("set-cookie");
	if (combined === null) return [];
	return combined.split(MULTI_COOKIE_SPLIT_REGEX);
}
