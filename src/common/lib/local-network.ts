const OCTET_REGEX = /^\d{1,3}$/;
const UNQUALIFIED_HOST_REGEX = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
const IPV4_OCTETS = 4;
const IPV6_ULA_MASK = 0xfe00;
const IPV6_ULA_PREFIX = 0xfc00;
const IPV6_LINK_LOCAL_MASK = 0xffc0;
const IPV6_LINK_LOCAL_PREFIX = 0xfe80;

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

export const LOCAL_IPV6_RANGES = ["fc00::/7", "fe80::/10"] as const;

interface Ipv4Range {
	network: number;
	mask: number;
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

function isLocalIpv4(host: string): boolean {
	const value = ipv4ToInt(host);
	if (value === undefined) return false;
	return LOCAL_IPV4_CIDRS.some((range) => (value & range.mask) >>> 0 === range.network);
}

function isLocalIpv6(host: string): boolean {
	if (!host.includes(":")) return false;
	const firstHextet = host.split(":", 1)[0] ?? "";
	if (firstHextet.length === 0) return false;
	const leading = Number.parseInt(firstHextet, 16);
	if (!Number.isFinite(leading)) return false;
	return (leading & IPV6_ULA_MASK) === IPV6_ULA_PREFIX || (leading & IPV6_LINK_LOCAL_MASK) === IPV6_LINK_LOCAL_PREFIX;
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
