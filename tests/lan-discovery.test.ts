import { describe, expect, test } from "bun:test";

import { SERVER_DISCOVERY_DEFAULT_PORT, SERVER_DISCOVERY_PROBE } from "@reelvault/sdk/common";

import {
	discoverLanServers,
	type DiscoveryProbe,
	type DiscoveryTransport,
	type NativeDiscoveryModule,
	transportFromNativeModule,
} from "@/common/features/discovery/lan-discovery";

const COMPLETE_REPLY: Record<string, string> = {
	id: "srv-1",
	address: "http://192.168.1.20:3030",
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

	test("a transport failure rejects instead of reading as an empty scan", async () => {
		const transport: DiscoveryTransport = {
			available: true,
			probe: () => Promise.reject(new Error("no route to host")),
		};

		await expect(discoverLanServers(transport)).rejects.toThrow("no route to host");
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
		expect(await discoverLanServers(transport)).toEqual([{ id: "srv-1", url: "http://192.168.1.20:3030" }]);
		expect(calls).toEqual([["REELVAULT_DISCOVER_V1", 7878, 1500]]);
	});
});

describe("LAN discovery reply parsing", () => {
	test("lists a well-formed reply with its address reduced to an origin", async () => {
		const { transport } = replyingWith(replyText({ address: "http://192.168.1.20:3030/" }));

		expect(await discoverLanServers(transport)).toEqual([{ id: "srv-1", url: "http://192.168.1.20:3030" }]);
	});

	test("accepts the extra display fields an older server sends and keeps the name", async () => {
		const { transport } = replyingWith(replyText({ name: "Living room", version: "1.5.0", apiContractVersion: "1" }));

		expect(await discoverLanServers(transport)).toEqual([{ id: "srv-1", url: "http://192.168.1.20:3030", name: "Living room" }]);
	});

	test("leaves the name unset when a reply does not send one", async () => {
		const { transport } = replyingWith(replyText());

		const servers = await discoverLanServers(transport);

		expect(servers[0]?.name).toBeUndefined();
	});

	test("skips replies that are not JSON objects, have blank fields or have an address that is not a server URL", async () => {
		const { transport } = replyingWith(
			"not json",
			"[]",
			"null",
			replyText({ id: "" }),
			replyText({ address: "ftp://192.168.1.20" }),
			replyText({ address: "   " }),
		);

		expect(await discoverLanServers(transport)).toEqual([]);
	});

	test("skips a reply whose optional display field is blank or not text, as the reply schema requires", async () => {
		const { transport } = replyingWith(JSON.stringify({ ...COMPLETE_REPLY, name: "" }), JSON.stringify({ ...COMPLETE_REPLY, version: 7 }));

		expect(await discoverLanServers(transport)).toEqual([]);
	});

	test("skips replies whose id or optional display fields are only whitespace", async () => {
		const { transport } = replyingWith(
			replyText({ id: " " }),
			replyText({ name: "  " }),
			replyText({ version: " " }),
			replyText({ apiContractVersion: " " }),
		);

		expect(await discoverLanServers(transport)).toEqual([]);
	});

	test("trims surrounding whitespace from the id and the name", async () => {
		const { transport } = replyingWith(replyText({ id: " srv-1 ", name: " Salon " }));

		expect(await discoverLanServers(transport)).toEqual([{ id: "srv-1", url: "http://192.168.1.20:3030", name: "Salon" }]);
	});

	test("drops a reply that lacks the id or the address", async () => {
		const { transport } = replyingWith(replyWithout("id"), replyWithout("address"));

		expect(await discoverLanServers(transport)).toEqual([]);
	});

	test("keeps the first of two replies that share an id or an address", async () => {
		const { transport } = replyingWith(
			replyText(),
			replyText({ address: "http://192.168.1.30:3030" }),
			replyText({ id: "srv-2" }),
			replyText({ id: "srv-3", address: "http://192.168.1.40:3030" }),
		);

		const servers = await discoverLanServers(transport);

		expect(servers.map((server) => server.url)).toEqual(["http://192.168.1.20:3030", "http://192.168.1.40:3030"]);
	});

	test("orders servers by display label regardless of packet arrival order", async () => {
		// Names run opposite to addresses, so the expected order cannot come from sorting by url.
		const zebra = replyText({ id: "srv-z", address: "http://192.168.1.20:3030", name: "Zebra" });
		const alpha = replyText({ id: "srv-a", address: "http://192.168.1.30:3030", name: "Alpha" });
		const expected = ["srv-a", "srv-z"];

		const forward = replyingWith(zebra, alpha);
		const reversed = replyingWith(alpha, zebra);

		expect((await discoverLanServers(forward.transport)).map((server) => server.id)).toEqual(expected);
		expect((await discoverLanServers(reversed.transport)).map((server) => server.id)).toEqual(expected);
	});
});
