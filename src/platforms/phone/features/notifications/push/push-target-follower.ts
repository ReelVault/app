import { detach } from "@/common/lib/detach";

import type { PushTarget } from "./push-registrar";

export interface PushTargetSource {
	current(): PushTarget | undefined;
	subscribe(listener: () => void): () => void;
}

interface PushTargetDriver {
	sync(target: PushTarget): Promise<void>;
	/** `final` forgets the target for good: the session behind it has ended, so no later restore may revive it. */
	release(serverId: string, final?: boolean): Promise<void>;
}

export function followPushTargets(driver: PushTargetDriver, source: PushTargetSource): () => void {
	let last: PushTarget | undefined;
	const sync = (): void => {
		const next = source.current();
		if (JSON.stringify(next) === JSON.stringify(last)) return;
		const previous = last;
		last = next;
		if (next !== undefined) detach(driver.sync(next));
		else if (previous !== undefined) detach(driver.release(previous.serverId, true));
	};
	const unsubscribe = source.subscribe(sync);
	sync();
	return unsubscribe;
}
