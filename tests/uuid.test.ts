import { afterEach, describe, expect, spyOn, test } from "bun:test";

import { safeUuid } from "@/common/lib/uuid";

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CRYPTO_ERROR_PATTERN = /crypto/;

const originalCrypto: Crypto = globalThis.crypto;

function setGlobalCrypto(value: unknown): void {
	Object.defineProperty(globalThis, "crypto", { configurable: true, writable: true, value });
}

afterEach(() => {
	setGlobalCrypto(originalCrypto);
});

describe("safeUuid", () => {
	test("returns unique v4-shaped ids", () => {
		const ids = new Set(Array.from({ length: 100 }, () => safeUuid()));
		expect(ids.size).toBe(100);
		for (const id of ids) expect(id).toMatch(UUID_V4_PATTERN);
	});

	test("prefers crypto.randomUUID when available", () => {
		let randomValuesCalls = 0;
		setGlobalCrypto({
			randomUUID: () => "sentinel-uuid",
			getRandomValues: (array: Uint8Array) => {
				randomValuesCalls += 1;
				return array;
			},
		});
		expect(safeUuid()).toBe("sentinel-uuid");
		expect(randomValuesCalls).toBe(0);
	});

	test("falls back to crypto.getRandomValues without touching Math.random", () => {
		setGlobalCrypto({
			getRandomValues: <T extends ArrayBufferView>(array: T): T => {
				if (array instanceof Uint8Array) array.fill(0xab);
				return array;
			},
		});
		const mathRandom = spyOn(Math, "random").mockImplementation(() => {
			throw new Error("Math.random must not be used");
		});
		try {
			for (let i = 0; i < 20; i += 1) expect(safeUuid()).toMatch(UUID_V4_PATTERN);
			expect(mathRandom).not.toHaveBeenCalled();
		} finally {
			mathRandom.mockRestore();
		}
	});

	test("throws instead of falling back to Math.random when crypto is absent", () => {
		setGlobalCrypto(undefined);
		const mathRandom = spyOn(Math, "random").mockImplementation(() => {
			throw new Error("Math.random must not be used");
		});
		try {
			expect(() => safeUuid()).toThrow(CRYPTO_ERROR_PATTERN);
			expect(mathRandom).not.toHaveBeenCalled();
		} finally {
			mathRandom.mockRestore();
		}
	});

	test("throws when crypto provides neither randomUUID nor getRandomValues", () => {
		setGlobalCrypto({});
		expect(() => safeUuid()).toThrow(CRYPTO_ERROR_PATTERN);
	});
});
