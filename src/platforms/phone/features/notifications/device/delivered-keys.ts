import { noop } from "@/common/lib/noop";

export interface DeliveredKeyStore {
	get(key: string): Promise<string | undefined>;
	set(key: string, value: string): Promise<void>;
	remove(key: string): Promise<void>;
}

export interface DeliveredKeys {
	/**
	 * Presents at most once per key. The delivered check, the presentation and the mark run
	 * as one serialized step, so parallel events cannot both pass the check or lose each
	 * other's key. A failed presentation is not marked, so a retry may present again.
	 */
	presentOnce(key: string, present: () => Promise<void>): Promise<boolean>;
}

interface DeliveredKeysOptions {
	keysKey: string;
	legacyPrefix: string;
	limit: number;
}

function parseDeliveredKeys(raw: string | undefined, limit: number): string[] {
	if (raw === undefined) return [];
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((entry): entry is string => typeof entry === "string").slice(-limit);
	} catch {
		return [];
	}
}

export function createDeliveredKeys(store: DeliveredKeyStore, options: DeliveredKeysOptions): DeliveredKeys {
	let tail: Promise<void> = Promise.resolve();

	function run<T>(task: () => Promise<T>): Promise<T> {
		const result = (async () => {
			await tail;
			return task();
		})();
		tail = (async () => {
			try {
				await result;
			} catch {
				noop();
			}
		})();
		return result;
	}

	async function readKeys(): Promise<string[]> {
		return parseDeliveredKeys(await store.get(options.keysKey), options.limit);
	}

	async function writeKeys(keys: readonly string[]): Promise<void> {
		await store.set(options.keysKey, JSON.stringify(keys.slice(-options.limit)));
	}

	async function isDelivered(key: string): Promise<boolean> {
		const keys = await readKeys();
		if (keys.includes(key)) return true;
		// Legacy per-id keys predate the bounded ring; the store cannot enumerate
		// keys, so migrate a legacy entry into the ring the first time it is checked.
		if ((await store.get(`${options.legacyPrefix}${key}`)) === undefined) return false;
		await writeKeys([...keys, key]);
		await store.remove(`${options.legacyPrefix}${key}`);
		return true;
	}

	async function markDelivered(key: string): Promise<void> {
		const keys = await readKeys();
		await writeKeys([...keys.filter((entry) => entry !== key), key]);
		await store.remove(`${options.legacyPrefix}${key}`);
	}

	return {
		presentOnce(key, present) {
			return run(async () => {
				if (await isDelivered(key)) return false;
				await present();
				await markDelivered(key);
				return true;
			});
		},
	};
}
