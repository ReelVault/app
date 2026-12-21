import { describe, expect, test } from "bun:test";

import {
	buildCookieHeader,
	type CookieJar,
	deserializeJar,
	extractSetCookies,
	mergeParsedSetCookie,
	parseSetCookie,
	serializeJar,
} from "@/common/api/cookie-jar";

import { arrayOf, checkProperty, custom } from "./helpers/property.helper";

// The parse-then-merge composition production performs inline; kept local to these tests.
function mergeSetCookie(jar: CookieJar, header: string): CookieJar {
	const parsed = parseSetCookie(header);
	return parsed === undefined ? jar : mergeParsedSetCookie(jar, parsed);
}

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

	test("parses the two-factor challenge cookie with and without the secure prefix", () => {
		expect(parseSetCookie("better-auth.two_factor=challenge; Path=/; HttpOnly")?.name).toBe("better-auth.two_factor");
		expect(parseSetCookie("__Secure-better-auth.two_factor=challenge; Path=/; Secure")?.name).toBe("__Secure-better-auth.two_factor");
		expect(parseSetCookie("better-auth.two_factor.evil=challenge; Path=/")).toBeUndefined();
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

describe("merging a Set-Cookie header into a jar", () => {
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
	test("round-trips an allowlisted jar unchanged", () => {
		const jar = new Map([
			["better-auth.session_token", "tok"],
			["current_profile_id", "p1"],
		]);
		expect(deserializeJar(serializeJar(jar))).toEqual(jar);
	});

	test("drops names outside the allowlist instead of replaying them", () => {
		const restored = deserializeJar({
			"better-auth.session_token": "tok",
			"better-auth.two_factor": "challenge",
			evil: "1",
			"__Host-tracker": "2",
			"better-auth.session_token.bak": "3",
			"better-auth.two_factor.bak": "4",
		});
		expect(restored).toEqual(
			new Map([
				["better-auth.session_token", "tok"],
				["better-auth.two_factor", "challenge"],
			]),
		);
		expect(buildCookieHeader(restored)).toBe("better-auth.session_token=tok; better-auth.two_factor=challenge");
	});

	test("drops values that would inject another cookie into the header", () => {
		const restored = deserializeJar({
			"better-auth.session_token": "tok; current_profile_id=evil",
			current_profile_id: "tok\r\ncurrent_profile_id=evil",
			profile_unlock: "tok\nprofile_unlock=evil",
		});
		expect(restored).toEqual(new Map());
		expect(buildCookieHeader(restored)).toBeUndefined();
	});

	test("drops empty, padded, control-bearing and non-string values", () => {
		const restored = deserializeJar({
			"better-auth.session_token": "",
			current_profile_id: " p1",
			profile_unlock: 42,
			"__Secure-better-auth.session_token": { evil: true },
		});
		expect(restored).toEqual(new Map());
		const padded = deserializeJar({ current_profile_id: "p1 " });
		expect(padded).toEqual(new Map());
		const controlled = deserializeJar({ current_profile_id: "p1\u0007" });
		expect(controlled).toEqual(new Map());
	});

	test("keeps a legal token value with separators a cookie value may carry", () => {
		const restored = deserializeJar({
			"better-auth.session_token": "abc.def-ghi_jkl=mno",
			current_profile_id: "p-1_2.3",
		});
		expect(restored).toEqual(
			new Map([
				["better-auth.session_token", "abc.def-ghi_jkl=mno"],
				["current_profile_id", "p-1_2.3"],
			]),
		);
	});

	test("restores a missing or malformed record as an empty jar instead of throwing", () => {
		expect(deserializeJar(undefined)).toEqual(new Map());
		expect(deserializeJar(null)).toEqual(new Map());
		expect(deserializeJar("better-auth.session_token=tok")).toEqual(new Map());
		expect(deserializeJar(42)).toEqual(new Map());
		expect(deserializeJar(["better-auth.session_token=tok"])).toEqual(new Map());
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

const ALLOWED_NAMES = [
	/^(?:__Secure-)?better-auth\.session_token$/,
	/^(?:__Secure-)?better-auth\.two_factor$/,
	/^current_profile_id$/,
	/^profile_unlock$/,
];

describe("cookie jar properties", () => {
	const VALUE_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&'()*+-./:<=>?@[]^_`{|}~";
	const NAMES = [
		"better-auth.session_token",
		"__Secure-better-auth.session_token",
		"better-auth.two_factor",
		"__Secure-better-auth.two_factor",
		"current_profile_id",
		"profile_unlock",
		"foreign",
		"__Host-x",
		"",
	];

	function randomValue(random: () => number): string {
		return Array.from({ length: 1 + Math.floor(random() * 12) }, () => VALUE_CHARS[Math.floor(random() * VALUE_CHARS.length)]).join("");
	}

	const cookiePairs = custom((random) => ({
		name: NAMES[Math.floor(random() * NAMES.length)] ?? "",
		value: randomValue(random),
	}));

	test("a jar fed arbitrary Set-Cookie headers only ever holds allowlisted, non-empty cookies", () => {
		checkProperty(
			custom((random) =>
				Array.from({ length: 1 + Math.floor(random() * 10) }, () => {
					const name = NAMES[Math.floor(random() * NAMES.length)];
					const value = random() < 0.2 ? "" : randomValue(random);
					const expires = random() < 0.2 ? "; Max-Age=0" : "";

					return `${name}=${value}; Path=/${expires}`;
				}),
			),
			(headers) => {
				let jar = new Map<string, string>();
				for (const header of headers) jar = mergeSetCookie(jar, header);

				for (const [name, value] of jar) {
					expect(ALLOWED_NAMES.some((pattern) => pattern.test(name))).toBe(true);
					expect(value.length).toBeGreaterThan(0);
				}
			},
			{ runs: 200, seed: 0x434f4f4b },
		);
	});

	test("serializing and restoring a jar preserves every allowlisted cookie", () => {
		checkProperty(
			arrayOf(cookiePairs),
			(entries) => {
				const jar = new Map<string, string>(
					entries.map(({ name, value }) => [name, value] as const).filter(([name]) => ALLOWED_NAMES.some((pattern) => pattern.test(name))),
				);

				expect(deserializeJar(serializeJar(jar))).toEqual(jar);
			},
			{ runs: 200, seed: 0x4a41524a },
		);
	});

	test("the cookie header carries every jar entry and nothing else", () => {
		checkProperty(
			arrayOf(cookiePairs),
			(entries) => {
				const jar = new Map(entries.map(({ name, value }) => [name, value]));
				const header = buildCookieHeader(jar);
				if (jar.size === 0) {
					expect(header).toBeUndefined();
					return;
				}

				const parsed = new Map(
					(header ?? "").split("; ").map((pair) => {
						const separator = pair.indexOf("=");

						return [pair.slice(0, separator), pair.slice(separator + 1)];
					}),
				);
				expect(parsed).toEqual(jar);
			},
			{ runs: 200, seed: 0x48454144 },
		);
	});
});
