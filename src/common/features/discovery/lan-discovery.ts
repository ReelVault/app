import { SERVER_DISCOVERY_DEFAULT_PORT, SERVER_DISCOVERY_PROBE } from "@reelvault/sdk/common";
import { normalizeServerUrl } from "@/common/lib/server-url";

const DEFAULT_TIMEOUT_MS = 1_500;

export interface DiscoveredServer {
	readonly id: string;
	readonly url: string;
}

export interface DiscoveryProbe {
	readonly payload: string;
	readonly port: number;
	readonly timeoutMs: number;
}

export interface DiscoveryTransport {
	readonly available: boolean;
	probe(request: DiscoveryProbe): Promise<readonly string[]>;
}

export interface NativeDiscoveryModule {
	probe(payload: string, port: number, timeoutMs: number): Promise<string[]>;
}

const unavailableDiscoveryTransport: DiscoveryTransport = {
	available: false,
	probe: () => Promise.resolve([]),
};

export function transportFromNativeModule(nativeModule: NativeDiscoveryModule | null): DiscoveryTransport {
	if (nativeModule === null) return unavailableDiscoveryTransport;
	return {
		available: true,
		probe: (request) => nativeModule.probe(request.payload, request.port, request.timeoutMs),
	};
}

function nonEmptyText(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

// The display fields of ServerDiscoveryReplySchema: optional, but non-empty text when present.
const OPTIONAL_TEXT_FIELDS = ["name", "version", "apiContractVersion"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDiscoveryReply(text: string): DiscoveredServer | undefined {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return undefined;
	}
	if (!isRecord(value)) return undefined;
	const reply = value;
	const id = nonEmptyText(reply.id) ? reply.id : undefined;
	const address = nonEmptyText(reply.address) ? reply.address : undefined;
	if (id === undefined || address === undefined) return undefined;
	for (const field of OPTIONAL_TEXT_FIELDS) {
		if (field in reply && !nonEmptyText(reply[field])) return undefined;
	}
	const url = normalizeServerUrl(address);
	if (url === undefined) return undefined;
	return { id, url };
}

function dedupeServers(servers: readonly DiscoveredServer[]): DiscoveredServer[] {
	const seenIds = new Set<string>();
	const seenUrls = new Set<string>();
	const unique: DiscoveredServer[] = [];
	for (const server of servers) {
		if (seenIds.has(server.id) || seenUrls.has(server.url)) continue;
		seenIds.add(server.id);
		seenUrls.add(server.url);
		unique.push(server);
	}
	return unique;
}

export async function discoverLanServers(
	transport: DiscoveryTransport,
	timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<DiscoveredServer[]> {
	if (!transport.available) return [];
	// A transport rejection propagates: a failed scan is not an empty one.
	const replies = await transport.probe({ payload: SERVER_DISCOVERY_PROBE, port: SERVER_DISCOVERY_DEFAULT_PORT, timeoutMs });
	const servers: DiscoveredServer[] = [];
	for (const reply of replies) {
		const server = parseDiscoveryReply(reply);
		if (server !== undefined) servers.push(server);
	}
	return dedupeServers(servers);
}
