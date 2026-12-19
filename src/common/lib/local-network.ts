const OCTET_REGEX = /^\d{1,3}$/;
const UNQUALIFIED_HOST_REGEX = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
const IPV4_OCTETS = 4;
const IPV6_HEXTETS = 8;
const IPV6_GROUP_REGEX = /^[0-9a-f]{1,4}$/i;

/** Home-network name suffixes the server treats as local (`origin-trust`, `remote-access-tier`, `plugin.http`). */
export const LOCAL_HOST_SUFFIXES = [".lan", ".local", ".home", ".home.arpa", ".internal", ".localdomain", ".localhost"] as const;

// Mirrors `NON_PUBLIC_IPV4_RANGES` in reelvault/src/utils/http/url-guard.utils.ts, which `isLocalNetworkHost` uses.
export const LOCAL_IPV4_RANGES = [
	"0.0.0.0/8",
	"10.0.0.0/8",
	"100.64.0.0/10",
	"127.0.0.0/8",
	"169.254.0.0/16",
	"172.16.0.0/12",
	"192.0.0.0/24",
	"192.0.2.0/24",
	"192.88.99.0/24",
	"192.168.0.0/16",
	"198.18.0.0/15",
	"198.51.100.0/24",
	"203.0.113.0/24",
	"224.0.0.0/4",
	"240.0.0.0/4",
] as const;

// Shared with the iOS ATS exception generator so the matcher and the shipped plist cannot drift.
export const LOCAL_IPV6_RANGES = ["fc00::/7", "fe80::/10"] as const;

interface Ipv4Range {
	network: number;
	mask: number;
}

interface Ipv6Range {
	network: readonly number[];
	prefixBits: number;
}

function ipv4ToInt(ip: string): number | undefined {
	const parts = ip.split(".");
	if (parts.length !== IPV4_OCTETS) return undefined;
	let value = 0;
	for (const part of parts) {
		if (!OCTET_REGEX.test(part)) return undefined;
		const octet = Number(part);
		if (octet > 255) return undefined;
		value = ((value << 8) | octet) >>> 0;
	}
	return value;
}

function parseIpv4Range(cidr: string): Ipv4Range {
	const [base = "0.0.0.0", bits = "32"] = cidr.split("/");
	const network = ipv4ToInt(base) ?? 0;
	const prefix = Number.parseInt(bits, 10);
	const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
	return { network: (network & mask) >>> 0, mask };
}

const LOCAL_IPV4_CIDRS = LOCAL_IPV4_RANGES.map((cidr) => parseIpv4Range(cidr));

function isLocalIpv4Int(value: number): boolean {
	return LOCAL_IPV4_CIDRS.some((range) => (value & range.mask) >>> 0 === range.network);
}

function isLocalIpv4(host: string): boolean {
	const value = ipv4ToInt(host);
	if (value === undefined) return false;
	return isLocalIpv4Int(value);
}

/** Rewrites a dotted IPv4 tail inside an IPv6 literal into its two hex groups. */
function expandIpv4Tail(host: string): string | undefined {
	const lastColon = host.lastIndexOf(":");
	if (lastColon === -1) return host;
	const tail = host.slice(lastColon + 1);
	if (!tail.includes(".")) return host;
	const ipv4 = ipv4ToInt(tail);
	if (ipv4 === undefined) return undefined;
	const high = ((ipv4 >>> 16) & 0xffff).toString(16);
	const low = (ipv4 & 0xffff).toString(16);
	return `${host.slice(0, lastColon + 1)}${high}:${low}`;
}

function parseIpv6Groups(text: string): number[] | undefined {
	if (text.length === 0) return [];
	const groups: number[] = [];
	for (const group of text.split(":")) {
		if (!IPV6_GROUP_REGEX.test(group)) return undefined;
		groups.push(Number.parseInt(group, 16));
	}
	return groups;
}

function parseIpv6Host(host: string): number[] | undefined {
	const expanded = expandIpv4Tail(host);
	if (expanded === undefined) return undefined;
	const sections = expanded.split("::");
	if (sections.length > 2) return undefined;
	const head = parseIpv6Groups(sections[0] ?? "");
	if (head === undefined) return undefined;
	if (sections.length === 1) return head.length === IPV6_HEXTETS ? head : undefined;
	const tail = parseIpv6Groups(sections[1] ?? "");
	if (tail === undefined) return undefined;
	const missing = IPV6_HEXTETS - head.length - tail.length;
	if (missing < 1) return undefined;
	return [...head, ...Array.from({ length: missing }, () => 0), ...tail];
}

function parseIpv6Range(cidr: string): Ipv6Range {
	const [base = "", bits = "128"] = cidr.split("/");
	const network = parseIpv6Host(base);
	const prefixBits = Number.parseInt(bits, 10);
	if (network === undefined || !Number.isInteger(prefixBits) || prefixBits < 0 || prefixBits > 128) {
		throw new Error(`local-network: invalid IPv6 range ${cidr}`);
	}
	return { network, prefixBits };
}

const LOCAL_IPV6_CIDRS = LOCAL_IPV6_RANGES.map((cidr) => parseIpv6Range(cidr));

function ipv6MatchesRange(hextets: readonly number[], range: Ipv6Range): boolean {
	for (let index = 0; index < IPV6_HEXTETS; index += 1) {
		const remaining = range.prefixBits - index * 16;
		if (remaining <= 0) break;
		const mask = remaining >= 16 ? 0xffff : (0xffff << (16 - remaining)) & 0xffff;
		if (((hextets[index] ?? 0) & mask) !== ((range.network[index] ?? 0) & mask)) return false;
	}
	return true;
}

function isLocalIpv6(host: string): boolean {
	if (!host.includes(":")) return false;
	const hextets = parseIpv6Host(host);
	if (hextets === undefined) return false;
	if (hextets.slice(0, 7).every((value) => value === 0) && hextets[7] === 1) return true;
	// IPv4-mapped addresses (::ffff:127.0.0.1, ::ffff:7f00:1) inherit the IPv4 local-range table.
	if (hextets.slice(0, 5).every((value) => value === 0) && hextets[5] === 0xffff) {
		return isLocalIpv4Int((((hextets[6] ?? 0) << 16) | (hextets[7] ?? 0)) >>> 0);
	}
	return LOCAL_IPV6_CIDRS.some((range) => ipv6MatchesRange(hextets, range));
}

export function isLocalNetworkHostName(host: string): boolean {
	let normalized = host.trim().toLowerCase();
	if (normalized.startsWith("[") && normalized.endsWith("]")) normalized = normalized.slice(1, -1);
	const zoneIndex = normalized.indexOf("%");
	if (zoneIndex !== -1) normalized = normalized.slice(0, zoneIndex);
	if (normalized.length === 0) return false;
	if (normalized === "localhost" || normalized === "::1") return true;
	if (LOCAL_HOST_SUFFIXES.some((suffix) => normalized.endsWith(suffix))) return true;
	if (UNQUALIFIED_HOST_REGEX.test(normalized)) return true;
	if (isLocalIpv4(normalized)) return true;
	return isLocalIpv6(normalized);
}

export interface DevCleartextEnvironment {
	NODE_ENV?: string | undefined;
	EXPO_PUBLIC_ALLOW_INSECURE_HTTP?: string | undefined;
}

export function allowsInsecureDevHttp(env: DevCleartextEnvironment = process.env): boolean {
	return env.NODE_ENV === "development" && env.EXPO_PUBLIC_ALLOW_INSECURE_HTTP === "1";
}
