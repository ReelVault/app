import { describe, expect, test } from "bun:test";

import { decideQuickConnectScan, parseQuickConnectPayload, quickConnectScanStep } from "@/common/features/session/quick-connect-payload";

const SERVER = "https://media.example.com";
const OTHER_SERVER = "https://other.example.com";
const PAIR_URL = "https://reelvault.org/quick-connect?code=ABCD-EFGH";
const VOUCHER_URL = "https://reelvault.org/quick-connect?redeem=JKLM-2345";

describe("quickConnectScanStep", () => {
	test("a signed-in scan of a pairing code waits for confirmation before it approves", () => {
		const payload = parseQuickConnectPayload(PAIR_URL);
		expect(quickConnectScanStep({ payload, signedIn: true, currentServer: SERVER })).toEqual({
			kind: "confirm",
			action: "approve",
			code: "ABCD-EFGH",
		});
	});

	test("a signed-out scan of a voucher waits for confirmation before it signs in", () => {
		const payload = parseQuickConnectPayload(VOUCHER_URL);
		expect(quickConnectScanStep({ payload, signedIn: false, currentServer: SERVER })).toEqual({
			kind: "confirm",
			action: "redeem",
			code: "JKLM-2345",
		});
	});

	test("every other outcome is a notice and never a confirmation", () => {
		const pair = parseQuickConnectPayload(PAIR_URL);
		const voucher = parseQuickConnectPayload(VOUCHER_URL);
		const otherServer = parseQuickConnectPayload(`${VOUCHER_URL}&server=https%3A%2F%2Fother.example.com`);
		expect(quickConnectScanStep({ payload: pair, signedIn: false, currentServer: SERVER })).toEqual({
			kind: "notice",
			decision: "needs-login",
		});
		expect(quickConnectScanStep({ payload: voucher, signedIn: true, currentServer: SERVER })).toEqual({
			kind: "notice",
			decision: "already-signed-in",
		});
		expect(quickConnectScanStep({ payload: otherServer, signedIn: false, currentServer: SERVER })).toEqual({
			kind: "notice",
			decision: "other-server",
		});
		expect(quickConnectScanStep({ payload: null, signedIn: true, currentServer: SERVER })).toEqual({
			kind: "notice",
			decision: "invalid",
		});
	});
});

describe("decideQuickConnectScan", () => {
	test("reports invalid when no payload could be read", () => {
		expect(decideQuickConnectScan({ payload: null, signedIn: false, currentServer: SERVER })).toBe("invalid");
		expect(decideQuickConnectScan({ payload: null, signedIn: true, currentServer: SERVER })).toBe("invalid");
	});

	test("signed-out phone redeems a voucher", () => {
		const payload = parseQuickConnectPayload(VOUCHER_URL);
		expect(decideQuickConnectScan({ payload, signedIn: false, currentServer: SERVER })).toBe("redeem");
	});

	test("signed-out phone asks for sign-in before approving a pairing code", () => {
		const payload = parseQuickConnectPayload(PAIR_URL);
		expect(decideQuickConnectScan({ payload, signedIn: false, currentServer: SERVER })).toBe("needs-login");
	});

	test("signed-in phone approves a pairing code", () => {
		const payload = parseQuickConnectPayload(PAIR_URL);
		expect(decideQuickConnectScan({ payload, signedIn: true, currentServer: SERVER })).toBe("approve");
	});

	test("signed-in phone does not replace its session with a voucher", () => {
		const payload = parseQuickConnectPayload(VOUCHER_URL);
		expect(decideQuickConnectScan({ payload, signedIn: true, currentServer: SERVER })).toBe("already-signed-in");
	});

	test("a payload naming another server only reports that, signed in or out", () => {
		const voucher = parseQuickConnectPayload(`${VOUCHER_URL}&server=https%3A%2F%2Fother.example.com`);
		expect(decideQuickConnectScan({ payload: voucher, signedIn: false, currentServer: SERVER })).toBe("other-server");
		expect(decideQuickConnectScan({ payload: voucher, signedIn: true, currentServer: SERVER })).toBe("other-server");
	});

	test("a pairing code for another server is not approved", () => {
		const pair = parseQuickConnectPayload(`${PAIR_URL}&server=https%3A%2F%2Fother.example.com`);
		expect(decideQuickConnectScan({ payload: pair, signedIn: true, currentServer: SERVER })).toBe("other-server");
		expect(decideQuickConnectScan({ payload: pair, signedIn: false, currentServer: SERVER })).toBe("other-server");
	});

	test("a payload naming the current server is accepted", () => {
		const voucher = parseQuickConnectPayload(`${VOUCHER_URL}&server=https%3A%2F%2Fmedia.example.com`);
		expect(decideQuickConnectScan({ payload: voucher, signedIn: false, currentServer: SERVER })).toBe("redeem");
	});

	test("a payload without a server applies to the current server", () => {
		const voucher = parseQuickConnectPayload(VOUCHER_URL);
		expect(decideQuickConnectScan({ payload: voucher, signedIn: false, currentServer: OTHER_SERVER })).toBe("redeem");
	});

	test("a payload naming a server is other-server when no server is configured", () => {
		const voucher = parseQuickConnectPayload(`${VOUCHER_URL}&server=https%3A%2F%2Fmedia.example.com`);
		expect(decideQuickConnectScan({ payload: voucher, signedIn: false, currentServer: undefined })).toBe("other-server");
	});
});
