import type { getRandomValues, randomUUID } from "expo-crypto";

/** The crypto surface the app relies on; Hermes/RN ship no globalThis.crypto, so startup backs it with expo-crypto. */
export interface CryptoRandomSource {
	getRandomValues: typeof getRandomValues;
	randomUUID: typeof randomUUID;
}

interface CryptoTarget {
	crypto?: Crypto | undefined;
}

export function installCryptoPolyfill(source: CryptoRandomSource, target: CryptoTarget = globalThis): void {
	if (target.crypto !== undefined) return;
	Object.defineProperty(target, "crypto", {
		configurable: true,
		writable: true,
		value: {
			getRandomValues: source.getRandomValues,
			randomUUID: source.randomUUID,
		},
	});
}
