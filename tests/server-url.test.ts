import { describe, expect, test } from "bun:test";

import {
	inspectServerUrl,
	isInsecureHttpUrl,
	normalizeServerUrl,
	serverAddressUsesCleartext,
	serverHost,
	serverWasRemoved,
} from "@/common/lib/server-url";

describe("normalizeServerUrl", () => {
	test("adds https scheme when missing", () => {
		expect(normalizeServerUrl("media.example.com")).toBe("https://media.example.com");
		expect(normalizeServerUrl("example.com")).toBe("https://example.com");
	});

	test("keeps explicit http for LAN addresses", () => {
		expect(normalizeServerUrl("http://192.168.1.10:3030")).toBe("http://192.168.1.10:3030");
	});

	test("trims whitespace and trailing slash", () => {
		expect(normalizeServerUrl("  http://192.168.1.10:3030/  ")).toBe("http://192.168.1.10:3030");
	});

	test("drops path suffix", () => {
		expect(normalizeServerUrl("http://server:3030/sub/path")).toBe("http://server:3030");
	});

	test("rejects garbage", () => {
		expect(normalizeServerUrl("")).toBeUndefined();
		expect(normalizeServerUrl("   ")).toBeUndefined();
		expect(normalizeServerUrl("not a url at all??")).toBeUndefined();
		expect(normalizeServerUrl("ftp://server")).toBeUndefined();
	});

	test("defaults private IPv4 and loopback hosts to http", () => {
		expect(normalizeServerUrl("192.168.1.20:3030")).toBe("http://192.168.1.20:3030");
		expect(normalizeServerUrl("localhost:3030")).toBe("http://localhost:3030");
		expect(normalizeServerUrl("127.0.0.1")).toBe("http://127.0.0.1");
		expect(normalizeServerUrl("10.0.0.5")).toBe("http://10.0.0.5");
		expect(normalizeServerUrl("172.20.1.4")).toBe("http://172.20.1.4");
		expect(normalizeServerUrl("169.254.10.1")).toBe("http://169.254.10.1");
		expect(normalizeServerUrl("[::1]:3030")).toBe("http://[::1]:3030");
	});

	test("defaults .local hostnames to http", () => {
		expect(normalizeServerUrl("media.local:3030")).toBe("http://media.local:3030");
	});

	test("defaults public and out-of-range addresses to https", () => {
		expect(normalizeServerUrl("172.32.0.1")).toBe("https://172.32.0.1");
	});

	test("keeps explicit https on a private IP", () => {
		expect(normalizeServerUrl("https://192.168.1.20:3030")).toBe("https://192.168.1.20:3030");
	});

	test("rejects explicit cleartext to a public host in release", () => {
		expect(normalizeServerUrl("http://example.com")).toBeUndefined();
		expect(normalizeServerUrl("http://media.example:3030")).toBeUndefined();
		expect(inspectServerUrl("http://example.com")).toEqual({ problem: "insecure_http" });
	});

	test("allows explicit public cleartext only with the dev opt-in", () => {
		expect(normalizeServerUrl("http://example.com", { allowPublicCleartext: true })).toBe("http://example.com");
		expect(inspectServerUrl("http://example.com", { allowPublicCleartext: true })).toEqual({ url: "http://example.com" });
	});

	test("keeps explicit http to local and single-label LAN hosts", () => {
		expect(normalizeServerUrl("http://media.lan:3030")).toBe("http://media.lan:3030");
		expect(normalizeServerUrl("http://reelvault:3030")).toBe("http://reelvault:3030");
	});

	test("aligns local-network hosts with the server: CGNAT/Tailscale, IPv6 local ranges and local suffixes", () => {
		expect(normalizeServerUrl("100.64.0.1:3030")).toBe("http://100.64.0.1:3030");
		expect(normalizeServerUrl("http://100.120.10.5:3030")).toBe("http://100.120.10.5:3030");
		expect(normalizeServerUrl("http://[fd00::1]:3030")).toBe("http://[fd00::1]:3030");
		expect(normalizeServerUrl("http://[fe80::1]:3030")).toBe("http://[fe80::1]:3030");
		expect(normalizeServerUrl("http://mybox.home:3030")).toBe("http://mybox.home:3030");
		expect(normalizeServerUrl("http://nas.localdomain:3030")).toBe("http://nas.localdomain:3030");
		expect(normalizeServerUrl("http://api.localhost:3030")).toBe("http://api.localhost:3030");
		expect(normalizeServerUrl("http://100.128.0.1:3030")).toBeUndefined();
		expect(normalizeServerUrl("http://[2606:4700:4700::1111]")).toBeUndefined();
	});
});

describe("insecure cleartext detection", () => {
	test("flags cleartext requests to public hosts only", () => {
		expect(isInsecureHttpUrl("http://example.com/v1/me")).toBe(true);
		expect(isInsecureHttpUrl("http://192.168.1.10:3030/v1/me")).toBe(false);
		expect(isInsecureHttpUrl("http://reelvault:3030/v1/me")).toBe(false);
		expect(isInsecureHttpUrl("http://100.100.1.2:3030/v1/me")).toBe(false);
		expect(isInsecureHttpUrl("http://[fd12::1]:3030/v1/me")).toBe(false);
		expect(isInsecureHttpUrl("https://example.com/v1/me")).toBe(false);
		expect(isInsecureHttpUrl("http://example.com/v1/me", { allowPublicCleartext: true })).toBe(false);
	});

	test("warns whenever the address uses cleartext HTTP", () => {
		expect(serverAddressUsesCleartext("192.168.1.10:3030")).toBe(true);
		expect(serverAddressUsesCleartext("http://example.com")).toBe(true);
		expect(serverAddressUsesCleartext("https://example.com")).toBe(false);
		expect(serverAddressUsesCleartext("not a url at all??")).toBe(false);
	});
});

describe("serverHost", () => {
	test("returns the host with its port for a valid URL", () => {
		expect(serverHost("http://192.168.1.10:3030")).toBe("192.168.1.10:3030");
		expect(serverHost("https://media.example.com")).toBe("media.example.com");
	});

	test("falls back to a dash for missing or malformed values instead of throwing", () => {
		expect(serverHost(undefined)).toBe("—");
		expect(serverHost("")).toBe("—");
		expect(serverHost("not a url at all??")).toBe("—");
		expect(serverHost("example.com")).toBe("—");
	});
});

describe("serverWasRemoved", () => {
	test("a server still on the list was not removed, however the removal ended", () => {
		expect(serverWasRemoved([{ id: "a" }, { id: "b" }], "a")).toBe(false);
	});

	test("a server gone from the list was removed", () => {
		expect(serverWasRemoved([{ id: "b" }], "a")).toBe(true);
		expect(serverWasRemoved([], "a")).toBe(true);
	});
});
