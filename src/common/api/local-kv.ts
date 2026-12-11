import { createMMKV } from "react-native-mmkv";
import type { StateStorage } from "zustand/middleware";
import type { PersistentStore } from "./persistent-store";

const kv = createMMKV({ id: "reelvault-local" });

export const localKvStateStorage: StateStorage = {
	getItem: (name) => kv.getString(name) ?? null,
	setItem: (name, value) => {
		kv.set(name, value);
	},
	removeItem: (name) => {
		kv.remove(name);
	},
};

export class LocalKvPersistentStore implements PersistentStore {
	get(key: string): Promise<string | undefined> {
		return Promise.resolve(kv.getString(key));
	}

	set(key: string, value: string): Promise<void> {
		kv.set(key, value);
		return Promise.resolve();
	}

	remove(key: string): Promise<void> {
		kv.remove(key);
		return Promise.resolve();
	}
}

export const queryCacheMmkv = createMMKV({ id: "reelvault-query-cache" });
