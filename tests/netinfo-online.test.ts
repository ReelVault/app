import { describe, expect, test } from "bun:test";

import { netInfoOnline } from "@/common/features/session/netinfo-online";

describe("netInfoOnline", () => {
	test("a LAN link without internet reachability is online", () => {
		expect(netInfoOnline({ isConnected: true, isInternetReachable: false })).toBe(true);
	});

	test("a connected device with internet reachability is online", () => {
		expect(netInfoOnline({ isConnected: true, isInternetReachable: true })).toBe(true);
	});

	test("a disconnected device is offline", () => {
		expect(netInfoOnline({ isConnected: false, isInternetReachable: false })).toBe(false);
		expect(netInfoOnline({ isConnected: false, isInternetReachable: true })).toBe(false);
	});

	test("an unknown connection is offline", () => {
		expect(netInfoOnline({ isConnected: null, isInternetReachable: null })).toBe(false);
	});
});
