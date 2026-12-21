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
	// MMKV throws synchronously; the PersistentStore contract promises a rejection,
	// so a synchronous failure is caught here and returned as one.
	get(key: string): Promise<string | undefined> {
		try {
			return Promise.resolve(getLocalKv().getString(key));
		} catch (error) {
			return Promise.reject(error);
		}
	}

	set(key: string, value: string): Promise<void> {
		try {
			getLocalKv().set(key, value);
			return Promise.resolve();
		} catch (error) {
			return Promise.reject(error);
		}
	}

	remove(key: string): Promise<void> {
		try {
			getLocalKv().remove(key);
			return Promise.resolve();
		} catch (error) {
			return Promise.reject(error);
		}
	}
}
