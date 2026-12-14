import { describe, expect, test } from "bun:test";
import { normalizeServerUrl, serverHost, serverWasRemoved } from "@/common/lib/server-url";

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
