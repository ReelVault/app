type MaybeCryptoGlobal = Omit<typeof globalThis, "crypto"> & { crypto?: Crypto | undefined };

export function safeUuid(): string {
	const globalCrypto: Crypto | undefined = (globalThis as MaybeCryptoGlobal).crypto;
	if (globalCrypto === undefined) {
		throw new Error("safeUuid: globalThis.crypto is unavailable; install the crypto polyfill at startup");
	}
	if (typeof globalCrypto.randomUUID === "function") return globalCrypto.randomUUID();
	if (typeof globalCrypto.getRandomValues !== "function") {
		throw new Error("safeUuid: globalThis.crypto has neither randomUUID nor getRandomValues; install the crypto polyfill at startup");
	}
	return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (char) => {
		const digit = Number.parseInt(char, 10);
		const randomByte = globalCrypto.getRandomValues(new Uint8Array(1))[0];
		// 15 >> (digit / 4) scopes the random nibble so the version (4) and variant (8/9/a/b) stay RFC 4122-valid.
		return (digit ^ (randomByte & (15 >> (digit / 4)))).toString(16);
	});
}
