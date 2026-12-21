import { describe, expect, test } from "bun:test";

import type { PushTarget } from "@/platforms/phone/features/notifications/push/push-registrar";
import { followPushTargets } from "@/platforms/phone/features/notifications/push/push-target-follower";

const SERVER = "http://192.168.1.10:3030";
const OTHER_SERVER = "http://192.168.1.11:3030";
const TARGET: PushTarget = { serverId: SERVER, profileId: "profile-a", wanted: true };
const OTHER_TARGET: PushTarget = { serverId: OTHER_SERVER, profileId: "profile-b", wanted: true };

function settableSource(initial: PushTarget | undefined) {
	let current = initial;
	let listener: (() => void) | undefined;
	let subscribed = false;
	return {
		source: {
			current: () => current,
			subscribe: (next: () => void) => {
				listener = next;
				subscribed = true;
				return () => {
					listener = undefined;
					subscribed = false;
				};
			},
		},
		set(next: PushTarget | undefined): void {
			current = next;
			listener?.();
		},
		isSubscribed: () => subscribed,
	};
}

function recordingDriver(): {
	calls: string[];
	driver: { sync(target: PushTarget): Promise<void>; release(serverId: string, final?: boolean): Promise<void> };
} {
	const calls: string[] = [];
	return {
		calls,
		driver: {
			sync: (target) => {
				calls.push(`sync:${target.serverId}`);
				return Promise.resolve();
			},
			release: (serverId, final) => {
				calls.push(`release:${serverId}:${final === true}`);
				return Promise.resolve();
			},
		},
	};
}

describe("following push targets", () => {
	test("syncs the registrar with the target that is present when following starts", () => {
		const { calls, driver } = recordingDriver();
		const { source } = settableSource(TARGET);

		followPushTargets(driver, source);

		expect(calls).toEqual([`sync:${SERVER}`]);
	});

	test("releases the server when its target disappears, so a session that ends removes its device", () => {
		const { calls, driver } = recordingDriver();
		const sessionSource = settableSource(TARGET);
		followPushTargets(driver, sessionSource.source);

		sessionSource.set(undefined);

		expect(calls).toEqual([`sync:${SERVER}`, `release:${SERVER}:true`]);
	});

	test("does nothing when the target is unchanged and releases nothing before any target was seen", () => {
		const { calls, driver } = recordingDriver();
		const sessionSource = settableSource(undefined);
		followPushTargets(driver, sessionSource.source);

		sessionSource.set(undefined);
		sessionSource.set(TARGET);
		sessionSource.set({ ...TARGET });

		expect(calls).toEqual([`sync:${SERVER}`]);
	});

	test("switching to another server syncs the new server and leaves the old one to the registrar", () => {
		const { calls, driver } = recordingDriver();
		const sessionSource = settableSource(TARGET);
		followPushTargets(driver, sessionSource.source);

		sessionSource.set(OTHER_TARGET);

		expect(calls).toEqual([`sync:${SERVER}`, `sync:${OTHER_SERVER}`]);
	});

	test("a change of notification settings that keeps the target syncs it again", () => {
		const { calls, driver } = recordingDriver();
		const sessionSource = settableSource(TARGET);
		followPushTargets(driver, sessionSource.source);

		sessionSource.set({ ...TARGET, wanted: false });

		expect(calls).toEqual([`sync:${SERVER}`, `sync:${SERVER}`]);
	});

	test("stopping the follower unsubscribes and ignores later changes", () => {
		const { calls, driver } = recordingDriver();
		const sessionSource = settableSource(TARGET);
		const stop = followPushTargets(driver, sessionSource.source);

		stop();
		sessionSource.set(undefined);

		expect(sessionSource.isSubscribed()).toBe(false);
		expect(calls).toEqual([`sync:${SERVER}`]);
	});
});
