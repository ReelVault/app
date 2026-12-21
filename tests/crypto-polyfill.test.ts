import { afterEach, describe, expect, test } from "bun:test";

import type { CryptoRandomSource } from "@/common/lib/crypto-polyfill";
import { installCryptoPolyfill } from "@/common/lib/crypto-polyfill";
import { safeUuid } from "@/common/lib/uuid";

const originalCrypto: Crypto = globalThis.crypto;

function setGlobalCrypto(value: unknown): void {
	Object.defineProperty(globalThis, "crypto", { configurable: true, writable: true, value });
}

afterEach(() => {
	setGlobalCrypto(originalCrypto);
});

type FakeSource = CryptoRandomSource & { randomValuesCalls: number; randomUUIDCalls: number };

function createSource(fillByte: number, uuid: string): FakeSource {
	const source: FakeSource = {
		randomValuesCalls: 0,
		randomUUIDCalls: 0,
		getRandomValues(array) {
			source.randomValuesCalls += 1;
			if (array instanceof Uint8Array) array.fill(fillByte);
			return array;
		},
		randomUUID() {
			source.randomUUIDCalls += 1;
			return uuid;
		},
	};
	return source;
}

describe("installCryptoPolyfill", () => {
	test("installs the source when the target has no crypto", () => {
		const target: { crypto?: Crypto | undefined } = {};
		const source = createSource(0xcd, "installed-uuid-4000-8000-000000000001");

		installCryptoPolyfill(source, target);

		expect(target.crypto?.randomUUID()).toBe("installed-uuid-4000-8000-000000000001");
		const bytes = new Uint8Array(4);
		expect(target.crypto?.getRandomValues(bytes)).toBe(bytes);
		expect([...bytes]).toEqual([0xcd, 0xcd, 0xcd, 0xcd]);
		expect(source.randomUUIDCalls).toBe(1);
		expect(source.randomValuesCalls).toBe(1);
	});

	test("installs when the target crypto is explicitly undefined", () => {
		const target: { crypto?: Crypto | undefined } = { crypto: undefined };
		installCryptoPolyfill(createSource(0x01, "undefined-target-uuid-4000-8000-000000000002"), target);
		expect(target.crypto?.randomUUID()).toBe("undefined-target-uuid-4000-8000-000000000002");
	});

	test("leaves an existing crypto untouched", () => {
		const existing = { randomUUID: () => "existing-uuid-4000-8000-000000000003" } as unknown as Crypto;
		const target: { crypto?: Crypto | undefined } = { crypto: existing };
		const source = createSource(0x01, "replacement-uuid-4000-8000-000000000004");

		installCryptoPolyfill(source, target);

		expect(target.crypto).toBe(existing);
		expect(target.crypto?.randomUUID()).toBe("existing-uuid-4000-8000-000000000003");
		expect(source.randomUUIDCalls).toBe(0);
	});

	test("is idempotent: a second install never replaces the first", () => {
		const target: { crypto?: Crypto | undefined } = {};
		installCryptoPolyfill(createSource(0x01, "first-uuid-4000-8000-000000000005"), target);
		installCryptoPolyfill(createSource(0x02, "second-uuid-4000-8000-000000000006"), target);
		expect(target.crypto?.randomUUID()).toBe("first-uuid-4000-8000-000000000005");
	});

	test("feeds safeUuid on a global without crypto", () => {
		setGlobalCrypto(undefined);
		installCryptoPolyfill(createSource(0xab, "polyfilled-uuid-4000-8000-000000000007"));
		expect(safeUuid()).toBe("polyfilled-uuid-4000-8000-000000000007");
	});
});
