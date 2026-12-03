import { describe, expect, test } from "bun:test";
import { buildCookieHeader, deserializeJar, extractSetCookies, mergeSetCookie, parseSetCookie, serializeJar } from "@/client/cookie-jar";

describe("parseSetCookie", () => {
	test("parses session cookie with attributes", () => {
		const parsed = parseSetCookie("better-auth.session_token=abc.def; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800");
		expect(parsed).toEqual({ name: "better-auth.session_token", value: "abc.def", expired: false });
	});

	test("parses secure-prefixed session cookie", () => {
		const parsed = parseSetCookie("__Secure-better-auth.session_token=tok; Path=/; Secure");
		expect(parsed).toEqual({ name: "__Secure-better-auth.session_token", value: "tok", expired: false });
	});

	test("parses profile cookies", () => {
		expect(parseSetCookie("current_profile_id=p1; Path=/")?.name).toBe("current_profile_id");
		expect(parseSetCookie("profile_unlock=unlock-token; Path=/")?.name).toBe("profile_unlock");
	});

	test("rejects foreign cookies", () => {
		expect(parseSetCookie("other=1; Path=/")).toBeUndefined();
		expect(parseSetCookie("__Host-tracker=1; Path=/")).toBeUndefined();
		expect(parseSetCookie("not-a-pair")).toBeUndefined();
	});

	test("marks max-age=0 as expired", () => {
		const parsed = parseSetCookie("profile_unlock=old; Path=/; Max-Age=0");
		expect(parsed?.expired).toBe(true);
	});

	test("marks past expires as expired", () => {
		const parsed = parseSetCookie("better-auth.session_token=old; Expires=Wed, 21 Oct 2015 07:28:00 GMT");
		expect(parsed?.expired).toBe(true);
	});

	test("future expires is not expired", () => {
		const parsed = parseSetCookie("better-auth.session_token=tok; Expires=Wed, 21 Oct 2099 07:28:00 GMT");
		expect(parsed?.expired).toBe(false);
	});
});

describe("mergeSetCookie", () => {
	test("sets new cookie", () => {
		const merged = mergeSetCookie(new Map(), "better-auth.session_token=tok; Path=/");
		expect(merged.get("better-auth.session_token")).toBe("tok");
	});

	test("replaces existing value", () => {
		const merged = mergeSetCookie(new Map([["current_profile_id", "p1"]]), "current_profile_id=p2; Path=/");
		expect(merged.get("current_profile_id")).toBe("p2");
	});

	test("removes expired cookie", () => {
		const merged = mergeSetCookie(new Map([["profile_unlock", "t"]]), "profile_unlock=t; Path=/; Max-Age=0");
		expect(merged.has("profile_unlock")).toBe(false);
	});

	test("removes cookie with empty value", () => {
		const merged = mergeSetCookie(new Map([["profile_unlock", "t"]]), "profile_unlock=; Path=/");
		expect(merged.has("profile_unlock")).toBe(false);
	});

	test("keeps jar untouched for foreign cookie", () => {
		const jar = new Map([["keep", "1"]]);
		expect(mergeSetCookie(jar, "foreign=1")).toBe(jar);
	});
});

describe("buildCookieHeader", () => {
	test("returns undefined for empty jar", () => {
		expect(buildCookieHeader(new Map())).toBeUndefined();
	});

	test("joins pairs", () => {
		const header = buildCookieHeader(
			new Map([
				["better-auth.session_token", "tok"],
				["current_profile_id", "p1"],
			]),
		);
		expect(header).toBe("better-auth.session_token=tok; current_profile_id=p1");
	});
});

describe("serializeJar / deserializeJar", () => {
	test("round-trips", () => {
		const jar = new Map([
			["a", "1"],
			["b", "2"],
		]);
		expect(deserializeJar(serializeJar(jar))).toEqual(jar);
	});
});

describe("extractSetCookies", () => {
	test("uses getSetCookie when available", () => {
		const headers = new Headers();
		headers.append("set-cookie", "better-auth.session_token=a; Path=/");
		headers.append("set-cookie", "current_profile_id=p1; Path=/");
		expect(extractSetCookies(headers)).toHaveLength(2);
	});

	test("splits combined header in fallback", () => {
		const headers = new Headers();
		headers.append("set-cookie", "better-auth.session_token=a; Path=/");
		headers.append("set-cookie", "profile_unlock=1; Path=/");
		Object.assign(headers, { getSetCookie: undefined });
		const extracted = extractSetCookies(headers);
		expect(extracted).toHaveLength(2);
		expect(extracted[0]?.trim()).toStartWith("better-auth.session_token=a");
		expect(extracted[1]?.trim()).toStartWith("profile_unlock=1");
	});

	test("returns empty without header", () => {
		expect(extractSetCookies(new Headers())).toEqual([]);
	});
});
