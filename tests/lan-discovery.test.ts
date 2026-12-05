import { describe, expect, test } from "bun:test";
import { SERVER_DISCOVERY_DEFAULT_PORT, SERVER_DISCOVERY_PROBE, ServerDiscoveryReplySchema } from "@reelvault/sdk/common";
import {
	type DiscoveryProbe,
	type DiscoveryTransport,
	discoverLanServers,
	type NativeDiscoveryModule,
	transportFromNativeModule,
} from "@/features/discovery/lan-discovery";

const COMPLETE_REPLY: Record<string, string> = {
	name: "Living room",
	id: "srv-1",
	address: "http://192.168.1.20:3030",
	version: "1.5.0",
	apiContractVersion: "1",
};

function replyText(overrides: Record<string, string> = {}): string {
	return JSON.stringify({ ...COMPLETE_REPLY, ...overrides });
}

function replyWithout(field: string): string {
	return JSON.stringify(Object.fromEntries(Object.entries(COMPLETE_REPLY).filter(([key]) => key !== field)));
}

function replyingWith(...replies: string[]): { transport: DiscoveryTransport; probes: DiscoveryProbe[] } {
	const probes: DiscoveryProbe[] = [];
	const transport: DiscoveryTransport = {
		available: true,
		probe: (request) => {
			probes.push(request);
			return Promise.resolve(replies);
		},
	};
	return { transport, probes };
}

describe("LAN discovery probe", () => {
	test("sends the probe text to the discovery port with the default timeout", async () => {
		const { transport, probes } = replyingWith();

		await discoverLanServers(transport);

		expect(probes).toEqual([{ payload: "REELVAULT_DISCOVER_V1", port: 7878, timeoutMs: 1500 }]);
	});

	test("matches the probe text and port the server publishes", async () => {
		const { transport, probes } = replyingWith();

		await discoverLanServers(transport);

		expect(probes[0]?.payload).toBe(SERVER_DISCOVERY_PROBE);
		expect(probes[0]?.port).toBe(SERVER_DISCOVERY_DEFAULT_PORT);
	});

	test("passes an explicit timeout through to the transport", async () => {
		const { transport, probes } = replyingWith();

		await discoverLanServers(transport, 250);

		expect(probes[0]?.timeoutMs).toBe(250);
	});

	test("does not probe at all when the transport is unavailable", async () => {
		const { transport, probes } = replyingWith(replyText());
		const unavailable: DiscoveryTransport = { ...transport, available: false };

		expect(await discoverLanServers(unavailable)).toEqual([]);
		expect(probes).toEqual([]);
	});

	test("a missing native module leaves discovery unavailable and lists nothing", async () => {
		const transport = transportFromNativeModule(null);

		expect(transport.available).toBe(false);
		expect(await discoverLanServers(transport)).toEqual([]);
	});

	test("a native module gets the probe text, port and timeout, and its replies are parsed", async () => {
		const calls: unknown[][] = [];
		const nativeModule: NativeDiscoveryModule = {
			probe: (payload, port, timeoutMs) => {
				calls.push([payload, port, timeoutMs]);
				return Promise.resolve([replyText()]);
			},
		};
		const transport = transportFromNativeModule(nativeModule);

		expect(transport.available).toBe(true);
		expect(await discoverLanServers(transport)).toEqual([
			{ id: "srv-1", name: "Living room", version: "1.5.0", apiContractVersion: "1", url: "http://192.168.1.20:3030" },
		]);
		expect(calls).toEqual([["REELVAULT_DISCOVER_V1", 7878, 1500]]);
	});
});

describe("LAN discovery reply parsing", () => {
	test("lists a well-formed reply with its address reduced to an origin", async () => {
		const { transport } = replyingWith(replyText({ address: "http://192.168.1.20:3030/" }));

		expect(await discoverLanServers(transport)).toEqual([
			{ id: "srv-1", name: "Living room", version: "1.5.0", apiContractVersion: "1", url: "http://192.168.1.20:3030" },
		]);
	});

	test("skips replies that are not JSON objects, have blank fields or have an address that is not a server URL", async () => {
		const { transport } = replyingWith(
			"not json",
			"[]",
			"null",
			replyText({ name: "" }),
			replyText({ address: "ftp://192.168.1.20" }),
			replyText({ address: "   " }),
		);

		expect(await discoverLanServers(transport)).toEqual([]);
	});

	test("drops a reply that lacks any field the server requires", async () => {
		const required = [...(ServerDiscoveryReplySchema.required ?? [])].toSorted();
		expect(required).toEqual(["address", "apiContractVersion", "id", "name", "version"]);

		const { transport } = replyingWith(...required.map((field) => replyWithout(field)));

		expect(await discoverLanServers(transport)).toEqual([]);
	});

	test("keeps the first of two replies that share an id or an address", async () => {
		const { transport } = replyingWith(
			replyText({ name: "First" }),
			replyText({ name: "Same id, other address", address: "http://192.168.1.30:3030" }),
			replyText({ id: "srv-2", name: "Same address, other id" }),
			replyText({ id: "srv-3", name: "Third", address: "http://192.168.1.40:3030" }),
		);

		const servers = await discoverLanServers(transport);

		expect(servers.map((server) => server.name)).toEqual(["First", "Third"]);
	});
});
