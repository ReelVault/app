import { describe, expect, test } from "bun:test";

import { serverJarKey } from "@/common/api/storage-keys";

// SecureStore rejects keys with anything outside this alphabet.
const SECURE_STORE_KEY = /^[A-Za-z0-9._-]+$/;

describe("serverJarKey", () => {
	test("turns a URL origin into a SecureStore-valid key", () => {
		for (const id of ["http://192.168.1.10:3030", "https://media.example.com", "http://[::1]:3030"]) {
			expect(serverJarKey(id)).toMatch(SECURE_STORE_KEY);
		}
	});

	test("keeps distinct server ids distinct", () => {
		const ids = ["http://a:1", "http://a_3a_1", "http://a/1", "https://a:1", "http://[::1]:3030"];
		const keys = ids.map((id) => serverJarKey(id));
		expect(new Set(keys).size).toBe(ids.length);
	});
});
