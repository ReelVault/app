import { deleteItemAsync, getItemAsync, setItemAsync, WHEN_UNLOCKED_THIS_DEVICE_ONLY } from "expo-secure-store";

import type { PersistentStore } from "./persistent-store";

export class SecureStorePersistentStore implements PersistentStore {
	async get(key: string): Promise<string | undefined> {
		const raw = await getItemAsync(key);
		return raw ?? undefined;
	}

	async set(key: string, value: string): Promise<void> {
		await setItemAsync(key, value, {
			keychainAccessible: WHEN_UNLOCKED_THIS_DEVICE_ONLY,
		});
	}

	async remove(key: string): Promise<void> {
		await deleteItemAsync(key);
	}
}
