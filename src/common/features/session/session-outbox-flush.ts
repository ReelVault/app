import { currentOutboxOwner, flushMutationOutbox } from "@/common/api/outbox-runtime";
import { detach } from "@/common/lib/detach";

import { useSessionStore } from "./session-store";

/**
 * Replays the queued changes of the active owner once the session becomes ready
 * again (sign-in, quick connect, profile selection) instead of waiting for the
 * next reconnect or app start. Leaving ready clears the latch, so a later
 * re-authentication under the same owner flushes again.
 */
export function subscribeOutboxFlushOnSessionReady(flush: () => Promise<unknown> = flushMutationOutbox): () => void {
	let flushedOwner: string | undefined;
	return useSessionStore.subscribe((state) => {
		if (state.status !== "ready") {
			flushedOwner = undefined;
			return;
		}
		const owner = currentOutboxOwner();
		if (owner === flushedOwner) return;
		flushedOwner = owner;
		detach(flush());
	});
}
