export interface PersistentStore {
	get(key: string): Promise<string | undefined>;
	set(key: string, value: string): Promise<void>;
	remove(key: string): Promise<void>;
}

export class InMemoryPersistentStore implements PersistentStore {
	private readonly entries = new Map<string, string>();

	get(key: string): Promise<string | undefined> {
		return Promise.resolve(this.entries.get(key));
	}

	set(key: string, value: string): Promise<void> {
		this.entries.set(key, value);
		return Promise.resolve();
	}

	remove(key: string): Promise<void> {
		this.entries.delete(key);
		return Promise.resolve();
	}
}
