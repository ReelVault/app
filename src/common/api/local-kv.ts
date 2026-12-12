import { createMMKV, type MMKV } from "react-native-mmkv";
import type { StateStorage } from "zustand/middleware";
import type { PersistentStore } from "./persistent-store";

let localKv: MMKV | undefined;

function getLocalKv(): MMKV {
	localKv ??= createMMKV({ id: "reelvault-local" });
	return localKv;
}

export const localKvStateStorage: StateStorage = {
	getItem: (name) => getLocalKv().getString(name) ?? null,
	setItem: (name, value) => {
		getLocalKv().set(name, value);
	},
	removeItem: (name) => {
		getLocalKv().remove(name);
	},
};

export class LocalKvPersistentStore implements PersistentStore {
	get(key: string): Promise<string | undefined> {
		return Promise.resolve(getLocalKv().getString(key));
	}

	set(key: string, value: string): Promise<void> {
		getLocalKv().set(key, value);
		return Promise.resolve();
	}

	remove(key: string): Promise<void> {
		getLocalKv().remove(key);
		return Promise.resolve();
	}
}

let queryCache: MMKV | undefined;

function getQueryCache(): MMKV {
	queryCache ??= createMMKV({ id: "reelvault-query-cache" });
	return queryCache;
}

export const queryCacheMmkv: Pick<MMKV, "getString" | "set" | "remove" | "getAllKeys"> = {
	getString: (key) => getQueryCache().getString(key),
	set: (key, value) => {
		getQueryCache().set(key, value);
	},
	remove: (key) => getQueryCache().remove(key),
	getAllKeys: () => getQueryCache().getAllKeys(),
};
