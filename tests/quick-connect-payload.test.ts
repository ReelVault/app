import { describe, expect, test } from "bun:test";

import {
	kindRequiredByServerCode,
	nextQuickConnectDelay,
	parseQuickConnectPayload,
	type QuickConnectPayload,
} from "@/common/features/session/quick-connect-payload";

import fixtures from "./fixtures/quick-connect-payloads.json";

const SITE = "https://reelvault.org/quick-connect";

function kindOf(value: string | undefined): "pair" | "redeem" | undefined {
	if (value === undefined) return undefined;
	if (value === "pair" || value === "redeem") return value;
	throw new Error(`Unknown quick connect kind in fixture: ${value}`);
}

function expectationOf(expected: { kind: string; code: string; server?: string } | null): QuickConnectPayload | null {
	if (expected === null) return null;
	const kind = kindOf(expected.kind);
	if (kind === undefined) throw new Error("A fixture expectation needs a kind");
	return expected.server === undefined ? { kind, code: expected.code } : { kind, code: expected.code, server: expected.server };
}

describe("parseQuickConnectPayload fixture table", () => {
	for (const fixture of fixtures) {
		test(fixture.name, () => {
			const payload = parseQuickConnectPayload(fixture.input, kindOf(fixture.bareKind));
			expect(payload).toEqual(expectationOf(fixture.expected));
		});
	}
});

describe("parseQuickConnectPayload", () => {
	test("reads a pairing code from the query string", () => {
		expect(parseQuickConnectPayload(`${SITE}?code=ABCD-EFGH`)).toEqual({ kind: "pair", code: "ABCD-EFGH" });
	});

	test("reads a voucher code from the fragment", () => {
		expect(parseQuickConnectPayload(`${SITE}#redeem=JKLM2345`)).toEqual({ kind: "redeem", code: "JKLM-2345" });
	});

	test("ignores unknown parameters", () => {
		expect(parseQuickConnectPayload(`${SITE}?utm_source=qr&code=ABCD-EFGH&ref=abc`)).toEqual({ kind: "pair", code: "ABCD-EFGH" });
	});

	test("takes the kind from the URL even when a kind is passed for bare codes", () => {
		expect(parseQuickConnectPayload(`${SITE}?code=ABCD-EFGH`, "redeem")).toEqual({ kind: "pair", code: "ABCD-EFGH" });
	});

	test("needs the caller to name the kind for bare codes", () => {
		expect(parseQuickConnectPayload("ABCD-EFGH")).toBeNull();
		expect(parseQuickConnectPayload("ABCD-EFGH", "redeem")).toEqual({ kind: "redeem", code: "ABCD-EFGH" });
		expect(parseQuickConnectPayload("abcd efgh", "pair")).toEqual({ kind: "pair", code: "ABCD-EFGH" });
	});

	test("rejects codes of the wrong length or with characters outside the server alphabet", () => {
		expect(parseQuickConnectPayload("ABCD-EFG", "redeem")).toBeNull();
		expect(parseQuickConnectPayload("ABCD-EFGHJ", "redeem")).toBeNull();
		expect(parseQuickConnectPayload("ABCD-EFG0", "redeem")).toBeNull();
		expect(parseQuickConnectPayload("ABCD-EFGI", "redeem")).toBeNull();
		expect(parseQuickConnectPayload("ABCD-EFGO", "redeem")).toBeNull();
	});

	test("reads /quick-connect with or without a trailing slash and nothing else", () => {
		expect(parseQuickConnectPayload("https://reelvault.org/quick-connect/?code=ABCD-EFGH")).toEqual({ kind: "pair", code: "ABCD-EFGH" });
		expect(parseQuickConnectPayload("https://reelvault.org/login?code=ABCD-EFGH")).toBeNull();
		expect(parseQuickConnectPayload("https://reelvault.org/en/quick-connect?code=ABCD-EFGH")).toBeNull();
		expect(parseQuickConnectPayload("https://reelvault.org?code=ABCD-EFGH")).toBeNull();
		expect(parseQuickConnectPayload("ABCD-EFGH/", "redeem")).toBeNull();
	});

	test("accepts only http and https schemes", () => {
		expect(parseQuickConnectPayload("ftp://reelvault.org/quick-connect?code=ABCD-EFGH")).toBeNull();
		expect(parseQuickConnectPayload("reelvault://quick-connect?code=ABCD-EFGH")).toBeNull();
	});

	test("rejects a scheme-less link even though the server address form accepts one", () => {
		expect(parseQuickConnectPayload("reelvault.org/quick-connect?code=ABCD-EFGH")).toBeNull();
	});

	test("needs exactly one of code and redeem, and keeps them to one place", () => {
		expect(parseQuickConnectPayload(`${SITE}?code=ABCD-EFGH&redeem=JKLM-2345`)).toBeNull();
		expect(parseQuickConnectPayload(`${SITE}?code=ABCD-EFGH&code=JKLM-2345`)).toBeNull();
		expect(parseQuickConnectPayload(`${SITE}?code=ABCD-EFGH#redeem=JKLM-2345`)).toBeNull();
		expect(parseQuickConnectPayload(`${SITE}?server=https%3A%2F%2Fmedia.example.com`)).toBeNull();
	});

	test("does not take the website origin as the server", () => {
		expect(parseQuickConnectPayload(`${SITE}?code=ABCD-EFGH`)?.server).toBeUndefined();
	});

	test("canonicalizes the named server the way a stored server URL is normalized", () => {
		expect(parseQuickConnectPayload(`${SITE}?redeem=ABCD-EFGH&server=HTTPS%3A%2F%2FMEDIA.EXAMPLE.COM%3A443%2F`)).toEqual({
			kind: "redeem",
			code: "ABCD-EFGH",
			server: "https://media.example.com",
		});
	});

	test("rejects an empty, invalid or duplicated server parameter", () => {
		expect(parseQuickConnectPayload(`${SITE}?redeem=ABCD-EFGH&server=`)).toBeNull();
		expect(parseQuickConnectPayload(`${SITE}?redeem=ABCD-EFGH&server=ftp%3A%2F%2Fmedia.example.com`)).toBeNull();
		expect(
			parseQuickConnectPayload(`${SITE}?redeem=ABCD-EFGH&server=https%3A%2F%2Fa.example.com&server=https%3A%2F%2Fb.example.com`),
		).toBeNull();
	});

	test("rejects malformed percent-encoding", () => {
		expect(parseQuickConnectPayload(`${SITE}?code=%E0%A4%A`)).toBeNull();
	});

	test("returns null for empty input", () => {
		expect(parseQuickConnectPayload("", "redeem")).toBeNull();
		expect(parseQuickConnectPayload("   ", "redeem")).toBeNull();
	});
});

describe("kindRequiredByServerCode", () => {
	test("maps the pairing-code error to pair and the login-code error to redeem", () => {
		expect(kindRequiredByServerCode("quick_connect.code_requires_authorize")).toBe("pair");
		expect(kindRequiredByServerCode("quick_connect.code_requires_redeem")).toBe("redeem");
	});

	test("returns undefined for other error codes and for a missing code", () => {
		expect(kindRequiredByServerCode("auth.session_invalid")).toBeUndefined();
		expect(kindRequiredByServerCode("quick_connect.code_requires_redeem ")).toBeUndefined();
		expect(kindRequiredByServerCode(undefined)).toBeUndefined();
	});
});

describe("nextQuickConnectDelay", () => {
	test("polls every 3 seconds while checks succeed", () => {
		expect(nextQuickConnectDelay(0)).toBe(3_000);
	});

	test("doubles per consecutive failure up to a 15-second cap", () => {
		expect(nextQuickConnectDelay(1)).toBe(6_000);
		expect(nextQuickConnectDelay(2)).toBe(12_000);
		expect(nextQuickConnectDelay(3)).toBe(15_000);
		expect(nextQuickConnectDelay(10)).toBe(15_000);
	});

	test("a negative count reads as no failures yet", () => {
		expect(nextQuickConnectDelay(-2)).toBe(3_000);
	});
});
