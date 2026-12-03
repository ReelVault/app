type MaybeCryptoGlobal = Omit<typeof globalThis, "crypto"> & { crypto?: Crypto | undefined };

export function safeUuid(): string {
	const globalScope: MaybeCryptoGlobal = globalThis;
	const globalCrypto = globalScope.crypto;
	if (globalCrypto !== undefined && typeof globalCrypto.randomUUID === "function") return globalCrypto.randomUUID();
	return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (char) => {
		const randomByte = globalCrypto !== undefined ? globalCrypto.getRandomValues(new Uint8Array(1))[0] : Math.floor(Math.random() * 256);
		const value = (Number.parseInt(char, 10) ^ (randomByte & 15)) >> (Number.parseInt(char, 10) / 4);
		return value.toString(16);
	});
}
