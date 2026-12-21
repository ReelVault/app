import { describe, expect, test } from "bun:test";

import { allowsInsecureDevHttp, isLocalNetworkHostName } from "@/common/lib/local-network";

describe("isLocalNetworkHostName", () => {
	test("accepts loopback, RFC1918, link-local and CGNAT/Tailscale IPv4 ranges", () => {
		for (const host of [
			"localhost",
			"127.0.0.1",
			"127.8.9.10",
			"10.0.0.5",
			"172.16.0.1",
			"172.31.255.255",
			"192.168.1.20",
			"169.254.10.1",
			"100.64.0.1",
			"100.127.255.255",
		]) {
			expect(isLocalNetworkHostName(host)).toBe(true);
		}
	});

	test("accepts IPv6 loopback, unique-local and link-local addresses", () => {
		for (const host of ["::1", "[::1]", "fc00::1", "[fd12:3456::1]", "fe80::1", "[fe80::1%25eth0]"]) {
			expect(isLocalNetworkHostName(host)).toBe(true);
		}
	});

	test("accepts expanded loopback and IPv4-mapped IPv6 forms", () => {
		for (const host of [
			"0:0:0:0:0:0:0:1",
			"[0000:0000:0000:0000:0000:0000:0000:0001]",
			"::ffff:127.0.0.1",
			"::ffff:7f00:1",
			"[::ffff:c0a8:105]",
			"[::ffff:192.168.1.5]",
			"[0:0:0:0:0:ffff:c0a8:105]",
		]) {
			expect(isLocalNetworkHostName(host)).toBe(true);
		}
	});

	test("rejects public IPv4-mapped IPv6 and malformed IPv6 literals", () => {
		for (const host of ["::ffff:8.8.8.8", "::ffff:808:808", "[::ffff:0808:0808]", "2001:db8::", "1:2:3"]) {
			expect(isLocalNetworkHostName(host)).toBe(false);
		}
	});

	test("accepts the server's local domain suffixes and unqualified hostnames", () => {
		for (const host of [
			"reelvault",
			"printer.local",
			"reelvault.lan",
			"mybox.home",
			"nas.home.arpa",
			"vault.internal",
			"nas.localdomain",
			"api.localhost",
		]) {
			expect(isLocalNetworkHostName(host)).toBe(true);
		}
	});

	test("rejects public hosts and public IPv6 addresses", () => {
		for (const host of ["example.com", "8.8.8.8", "100.128.0.1", "172.32.0.1", "2606:4700:4700::1111"]) {
			expect(isLocalNetworkHostName(host)).toBe(false);
		}
	});
});

describe("allowsInsecureDevHttp", () => {
	test("requires both development mode and the explicit opt-in flag", () => {
		expect(allowsInsecureDevHttp({ NODE_ENV: "development", EXPO_PUBLIC_ALLOW_INSECURE_HTTP: "1" })).toBe(true);
		expect(allowsInsecureDevHttp({ NODE_ENV: "production", EXPO_PUBLIC_ALLOW_INSECURE_HTTP: "1" })).toBe(false);
		expect(allowsInsecureDevHttp({ NODE_ENV: "development" })).toBe(false);
		expect(allowsInsecureDevHttp({ EXPO_PUBLIC_ALLOW_INSECURE_HTTP: "1" })).toBe(false);
	});
});
