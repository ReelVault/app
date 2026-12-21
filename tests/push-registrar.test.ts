import { describe, expect, test } from "bun:test";

import type { PushDeviceRegistration, RegisterPushDeviceRequest } from "@reelvault/sdk/common";

import { noop } from "@/common/lib/noop";
import {
	attachPushRegistrar,
	createPushRegistrar,
	parsePendingRemovals,
	parsePushRegistration,
	type PendingPushRemoval,
	type PushPlatform,
	type PushRegistration,
	type PushRegistrationPorts,
	type PushTarget,
	type PushTokenResult,
	releasePushRegistration,
	retryPushRegistration,
	serializePendingRemovals,
	serializePushRegistration,
} from "@/platforms/phone/features/notifications/push/push-registrar";
import type { PushStatus } from "@/platforms/phone/features/notifications/push/push-status";

const SERVER = "http://192.168.1.10:3030";
const OTHER_SERVER = "http://192.168.1.11:3030";
const TARGET: PushTarget = { serverId: SERVER, profileId: "profile-a", wanted: true };
const OTHER_TARGET: PushTarget = { serverId: OTHER_SERVER, profileId: "profile-b", wanted: true };

interface FakeState {
	platform: PushPlatform | undefined;
	appVersion: string | undefined;
	token: string | undefined;
	tokenFailure: "unsupported" | "error" | undefined;
	statuses: PushStatus[];
	permissionGranted: boolean;
	activeServerId: string | undefined;
	activeProfileId: string | undefined;
	saved: PushRegistration | undefined;
	pending: PendingPushRemoval[];
	registerRequests: RegisterPushDeviceRequest[];
	registerFailures: unknown[];
	reuseDeviceId: boolean;
	unregisterFails: boolean;
	unregistered: string[];
	nextDeviceNumber: number;
	nowMs: number;
}

function registrationReply(deviceId: string): PushDeviceRegistration {
	const timestamp = "2026-12-04T10:00:00.000Z";
	return {
		device: {
			id: deviceId,
			platform: "android",
			appVersion: null,
			deviceName: null,
			profileId: null,
			createdAt: timestamp,
			lastSeenAt: timestamp,
		},
		created: true,
	};
}

function codedError(code: string): Error {
	return Object.assign(new Error(code), { code });
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
	let resolveRead: (value: T) => void = noop;
	const promise = new Promise<T>((resolve) => {
		resolveRead = resolve;
	});
	return { promise, resolve: resolveRead };
}

function fakePorts(overrides: Partial<FakeState> = {}): { state: FakeState; ports: PushRegistrationPorts } {
	const state: FakeState = {
		platform: "android",
		appVersion: "0.3.0",
		token: "token-1",
		tokenFailure: undefined,
		statuses: [],
		permissionGranted: true,
		activeServerId: SERVER,
		activeProfileId: "profile-a",
		saved: undefined,
		pending: [],
		registerRequests: [],
		registerFailures: [],
		reuseDeviceId: false,
		unregisterFails: false,
		unregistered: [],
		nextDeviceNumber: 1,
		nowMs: 1_000_000,
		...overrides,
	};
	const ports: PushRegistrationPorts = {
		get platform() {
			return state.platform;
		},
		get appVersion() {
			return state.appVersion;
		},
		activeServerId: () => state.activeServerId,
		activeProfileId: () => state.activeProfileId,
		loadRegistration: () => Promise.resolve(state.saved),
		saveRegistration: (registration) => {
			state.saved = registration;
			return Promise.resolve();
		},
		clearRegistration: () => {
			state.saved = undefined;
			return Promise.resolve();
		},
		loadPendingRemovals: () => Promise.resolve([...state.pending]),
		savePendingRemovals: (removals) => {
			state.pending = [...removals];
			return Promise.resolve();
		},
		requestPermission: () => Promise.resolve(state.permissionGranted),
		fetchToken: () => {
			if (state.tokenFailure !== undefined) return Promise.resolve({ kind: state.tokenFailure });
			return Promise.resolve(state.token === undefined ? { kind: "unsupported" as const } : { kind: "token" as const, token: state.token });
		},
		publishStatus: (status) => {
			state.statuses.push(status);
		},
		registerDevice: (request) => {
			state.registerRequests.push(request);
			const failure = state.registerFailures.shift();
			if (failure !== undefined) return Promise.reject(failure);
			const deviceId = state.reuseDeviceId && state.saved !== undefined ? state.saved.deviceId : `device-${state.nextDeviceNumber}`;
			state.nextDeviceNumber += 1;
			return Promise.resolve(registrationReply(deviceId));
		},
		unregisterDevice: (deviceId) => {
			if (state.unregisterFails) return Promise.reject(new Error("offline"));
			state.unregistered.push(deviceId);
			return Promise.resolve();
		},
		subscribeToTokenChanges: () => noop,
		now: () => state.nowMs,
	};
	return { state, ports };
}

describe("push registration", () => {
	test("registers the device once for the same server, profile and token", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);

		await registrar.sync(TARGET);
		await registrar.sync(TARGET);

		expect(state.registerRequests).toStrictEqual([{ token: "token-1", platform: "android", appVersion: "0.3.0", profileId: "profile-a" }]);
		expect(state.saved).toEqual({ serverId: SERVER, profileId: "profile-a", token: "token-1", deviceId: "device-1" });
	});

	test("omits the app version and profile from the request when they are not known", async () => {
		const { state, ports } = fakePorts({ appVersion: undefined, activeProfileId: undefined });

		await createPushRegistrar(ports).sync({ serverId: SERVER, profileId: undefined, wanted: true });

		expect(state.registerRequests).toStrictEqual([{ token: "token-1", platform: "android" }]);
	});

	test("registers nothing without a platform, a permission or a token", async () => {
		const withoutPlatform = fakePorts({ platform: undefined });
		await createPushRegistrar(withoutPlatform.ports).sync(TARGET);
		expect(withoutPlatform.state.registerRequests).toEqual([]);

		const refused = fakePorts({ permissionGranted: false });
		await createPushRegistrar(refused.ports).sync(TARGET);
		expect(refused.state.registerRequests).toEqual([]);

		const withoutToken = fakePorts({ token: undefined });
		await createPushRegistrar(withoutToken.ports).sync(TARGET);
		expect(withoutToken.state.registerRequests).toEqual([]);
	});

	test("a new token rolls the device over and removes the previous device on the same server", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		state.token = "token-2";
		await registrar.refresh();

		expect(state.registerRequests.map((request) => request.token)).toEqual(["token-1", "token-2"]);
		expect(state.unregistered).toEqual(["device-1"]);
		expect(state.saved).toEqual({ serverId: SERVER, profileId: "profile-a", token: "token-2", deviceId: "device-2" });
	});

	test("a new token answered with the same device removes nothing", async () => {
		const { state, ports } = fakePorts({ reuseDeviceId: true });
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		state.token = "token-2";
		await registrar.refresh();

		expect(state.registerRequests).toHaveLength(2);
		expect(state.unregistered).toEqual([]);
		expect(state.saved).toEqual({ serverId: SERVER, profileId: "profile-a", token: "token-2", deviceId: "device-1" });
	});

	test("a new profile on the same server registers again and removes the previous device", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		state.activeProfileId = "profile-b";
		await registrar.sync({ ...TARGET, profileId: "profile-b" });

		expect(state.registerRequests.map((request) => request.profileId)).toEqual(["profile-a", "profile-b"]);
		expect(state.unregistered).toEqual(["device-1"]);
		expect(state.saved?.profileId).toBe("profile-b");
	});

	test("quiet refusals are not retried inside the retry window but are after it", async () => {
		for (const code of ["notifications.push_disabled", "notifications.push_device_limit"]) {
			const { state, ports } = fakePorts({ registerFailures: [codedError(code)] });
			const registrar = createPushRegistrar(ports);

			await registrar.sync(TARGET);
			await registrar.sync(TARGET);

			expect(state.registerRequests).toHaveLength(1);
			expect(state.saved).toBeUndefined();

			state.nowMs += 60 * 60 * 1000;
			await registrar.sync(TARGET);

			expect(state.registerRequests).toHaveLength(2);
			expect(state.saved?.deviceId).toBe("device-1");
		}
	});

	test("publishes registering before each attempt and registered on success and on a settled sync", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);

		await registrar.sync(TARGET);
		await registrar.sync(TARGET);

		expect(state.statuses).toEqual([
			{ kind: "registering" },
			{ kind: "registered", serverId: SERVER, profileId: "profile-a", deviceId: "device-1" },
			{ kind: "registering" },
			{ kind: "registered", serverId: SERVER, profileId: "profile-a", deviceId: "device-1" },
		]);
	});

	test("publishes permissionDenied and registers nothing when permission is denied", async () => {
		const { state, ports } = fakePorts({ permissionGranted: false });

		await createPushRegistrar(ports).sync(TARGET);

		expect(state.statuses).toEqual([{ kind: "registering" }, { kind: "permissionDenied" }]);
		expect(state.registerRequests).toEqual([]);
	});

	test("publishes unsupported when there is no platform", async () => {
		const { state, ports } = fakePorts({ platform: undefined });

		await createPushRegistrar(ports).sync(TARGET);

		expect(state.statuses).toEqual([{ kind: "unsupported" }]);
		expect(state.registerRequests).toEqual([]);
	});

	test("publishes unsupported when the Expo project id is missing, so no token can be fetched", async () => {
		const { state, ports } = fakePorts({ tokenFailure: "unsupported" });

		await createPushRegistrar(ports).sync(TARGET);

		expect(state.statuses).toEqual([{ kind: "registering" }, { kind: "unsupported" }]);
		expect(state.registerRequests).toEqual([]);
	});

	test("publishes error when fetching the token fails", async () => {
		const { state, ports } = fakePorts({ tokenFailure: "error" });

		await createPushRegistrar(ports).sync(TARGET);

		expect(state.statuses).toEqual([{ kind: "registering" }, { kind: "error" }]);
		expect(state.registerRequests).toEqual([]);
	});

	test("publishes refused with the server code for a quiet refusal, without a new attempt inside the window", async () => {
		const { state, ports } = fakePorts({ registerFailures: [codedError("notifications.push_disabled")] });
		const registrar = createPushRegistrar(ports);

		await registrar.sync(TARGET);
		await registrar.sync(TARGET);

		expect(state.statuses).toEqual([
			{ kind: "registering" },
			{ kind: "refused", code: "notifications.push_disabled" },
			{ kind: "registering" },
			{ kind: "refused", code: "notifications.push_disabled" },
		]);
		expect(state.registerRequests).toHaveLength(1);
	});

	test("publishes refused for a coded failure and error for an uncoded failure", async () => {
		const coded = fakePorts({ registerFailures: [codedError("notifications.invalid_token")] });
		await createPushRegistrar(coded.ports).sync(TARGET);
		expect(coded.state.statuses).toEqual([{ kind: "registering" }, { kind: "refused", code: "notifications.invalid_token" }]);

		const uncoded = fakePorts({ registerFailures: [new Error("offline")] });
		await createPushRegistrar(uncoded.ports).sync(TARGET);
		expect(uncoded.state.statuses).toEqual([{ kind: "registering" }, { kind: "error" }]);
	});

	test("retry re-runs registration inside the quiet window and publishes the outcome", async () => {
		const { state, ports } = fakePorts({ registerFailures: [codedError("notifications.push_device_limit")] });
		const registrar = createPushRegistrar(ports);

		await registrar.sync(TARGET);
		await registrar.retry();

		expect(state.registerRequests).toHaveLength(2);
		expect(state.saved?.deviceId).toBe("device-1");
		expect(state.statuses.at(-1)).toEqual({
			kind: "registered",
			serverId: SERVER,
			profileId: "profile-a",
			deviceId: "device-1",
		});
	});

	test("retryPushRegistration re-runs the attached registrar, as the settings retry action does", async () => {
		const { state, ports } = fakePorts({ registerFailures: [codedError("notifications.push_disabled")] });
		const registrar = createPushRegistrar(ports);
		const detach = attachPushRegistrar(registrar);
		try {
			await registrar.sync(TARGET);
			await retryPushRegistration();
		} finally {
			detach();
		}

		expect(state.registerRequests).toHaveLength(2);
		expect(state.statuses.at(-1)?.kind).toBe("registered");
	});

	test("release publishes idle, so a released device is not shown as registered", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		await registrar.release(SERVER);

		expect(state.statuses.at(-1)).toEqual({ kind: "idle" });
	});

	test("a token that only appears later registers on the next sync", async () => {
		const { state, ports } = fakePorts({ token: undefined });
		const registrar = createPushRegistrar(ports);

		await registrar.sync(TARGET);
		expect(state.registerRequests).toEqual([]);

		state.token = "token-1";
		await registrar.refresh();

		expect(state.registerRequests).toHaveLength(1);
		expect(state.saved?.deviceId).toBe("device-1");
	});

	test("other failures never reject and are retried on the next sync", async () => {
		const { state, ports } = fakePorts({ registerFailures: [new Error("offline")] });
		const registrar = createPushRegistrar(ports);

		await expect(registrar.sync(TARGET)).resolves.toBeUndefined();
		await registrar.sync(TARGET);

		expect(state.registerRequests).toHaveLength(2);
		expect(state.saved?.deviceId).toBe("device-1");
	});

	test("signing in again after a release registers the device again", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		await registrar.release(SERVER);
		await registrar.sync(TARGET);

		expect(state.registerRequests).toHaveLength(2);
		expect(state.saved?.deviceId).toBe("device-2");
	});

	test("release unregisters the device of the released server and clears the record", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		await registrar.release(SERVER);

		expect(state.unregistered).toEqual(["device-1"]);
		expect(state.saved).toBeUndefined();
		expect(state.pending).toEqual([]);
	});

	test("release keeps a failed removal pending and retries it on the next registration of that server", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		state.unregisterFails = true;
		await registrar.release(SERVER);
		expect(state.saved).toBeUndefined();
		expect(state.pending).toEqual([{ serverId: SERVER, deviceId: "device-1" }]);

		state.unregisterFails = false;
		await registrar.sync(TARGET);

		expect(state.unregistered).toEqual(["device-1"]);
		expect(state.pending).toEqual([]);
		expect(state.saved?.deviceId).toBe("device-2");
	});

	test("register B after failed release from A", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		state.unregisterFails = true;
		await registrar.release(SERVER);

		state.activeServerId = OTHER_SERVER;
		state.activeProfileId = "profile-b";
		await registrar.sync(OTHER_TARGET);

		expect(state.saved).toEqual({ serverId: OTHER_SERVER, profileId: "profile-b", token: "token-1", deviceId: "device-2" });
		expect(state.pending).toEqual([{ serverId: SERVER, deviceId: "device-1" }]);
		expect(state.unregistered).toEqual([]);
	});

	test("switching back to the server with a failed removal removes that device first", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);
		state.unregisterFails = true;
		await registrar.release(SERVER);
		state.unregisterFails = false;

		state.activeServerId = OTHER_SERVER;
		state.activeProfileId = "profile-b";
		await registrar.sync(OTHER_TARGET);
		await registrar.release(OTHER_SERVER);
		state.activeServerId = SERVER;
		state.activeProfileId = "profile-a";
		await registrar.sync(TARGET);

		expect(state.unregistered).toEqual(["device-2", "device-1"]);
		expect(state.pending).toEqual([]);
		expect(state.saved).toEqual({ serverId: SERVER, profileId: "profile-a", token: "token-1", deviceId: "device-3" });
	});

	test("a removal for a server that is not active is queued and never sent to the active server", async () => {
		const { state, ports } = fakePorts({ activeServerId: OTHER_SERVER });
		state.saved = { serverId: SERVER, profileId: "profile-a", token: "token-0", deviceId: "device-0" };

		await createPushRegistrar(ports).release(SERVER);

		expect(state.unregistered).toEqual([]);
		expect(state.pending).toEqual([{ serverId: SERVER, deviceId: "device-0" }]);
		expect(state.saved).toBeUndefined();
	});

	test("a second failed removal never overwrites the pending removal of another server", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);
		state.unregisterFails = true;
		await registrar.release(SERVER);

		state.activeServerId = OTHER_SERVER;
		state.activeProfileId = "profile-b";
		await registrar.sync(OTHER_TARGET);
		await registrar.release(OTHER_SERVER);

		expect(state.pending).toEqual([
			{ serverId: SERVER, deviceId: "device-1" },
			{ serverId: OTHER_SERVER, deviceId: "device-2" },
		]);
	});

	test("a device replaced by a new token keeps its removal pending when the removal fails", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		state.unregisterFails = true;
		state.token = "token-2";
		await registrar.refresh();
		expect(state.pending).toEqual([{ serverId: SERVER, deviceId: "device-1" }]);

		state.unregisterFails = false;
		await registrar.refresh();

		expect(state.unregistered).toEqual(["device-1"]);
		expect(state.pending).toEqual([]);
	});

	test("release leaves the record of another server alone", async () => {
		const existing: PushRegistration = { serverId: OTHER_SERVER, profileId: undefined, token: "token-0", deviceId: "device-0" };
		const { state, ports } = fakePorts();
		state.saved = existing;

		await createPushRegistrar(ports).release(SERVER);

		expect(state.unregistered).toEqual([]);
		expect(state.saved).toEqual(existing);
	});

	test("turning every notification category off releases the device", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		await registrar.sync({ ...TARGET, wanted: false });

		expect(state.unregistered).toEqual(["device-1"]);
		expect(state.saved).toBeUndefined();
	});

	test("refresh re-runs the last target and does nothing before a target is set", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);

		await registrar.refresh();
		expect(state.registerRequests).toEqual([]);

		await registrar.sync(TARGET);
		state.token = "token-2";
		await registrar.refresh();
		expect(state.registerRequests).toHaveLength(2);
	});

	test("a release clears the target, so a refresh afterwards registers nothing", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		await registrar.release(SERVER);
		state.token = "token-2";
		await registrar.refresh();

		expect(state.registerRequests).toHaveLength(1);
	});

	test("restoring after a release registers the released target again, exactly once", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);
		await registrar.release(SERVER);
		expect(state.saved).toBeUndefined();

		await registrar.restore();
		await registrar.restore();

		expect(state.registerRequests).toHaveLength(2);
		expect(state.saved).toEqual({ serverId: SERVER, profileId: "profile-a", token: "token-1", deviceId: "device-2" });

		// The restored target is the live one again, so a refresh re-runs it (and the settled
		// registration dedupes instead of registering a third time).
		await registrar.refresh();
		expect(state.registerRequests).toHaveLength(2);
	});

	test("restoring without a release registers nothing", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);

		await registrar.restore();

		expect(state.registerRequests).toEqual([]);
	});

	test("a final release forgets the target, so restoring it registers nothing", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		await registrar.release(SERVER, true);
		expect(state.saved).toBeUndefined();

		await registrar.restore();
		await registrar.refresh();

		expect(state.registerRequests).toHaveLength(1);
		expect(state.saved).toBeUndefined();
	});

	test("a server switch while fetching the token aborts the registration without publishing a stale status", async () => {
		const { state, ports } = fakePorts();
		const originalFetchToken = ports.fetchToken;
		const registrar = createPushRegistrar({
			...ports,
			fetchToken: () => {
				state.activeServerId = OTHER_SERVER;
				return originalFetchToken();
			},
		});

		await registrar.sync(TARGET);

		expect(state.registerRequests).toEqual([]);
		expect(state.saved).toBeUndefined();
		expect(state.statuses).toEqual([{ kind: "registering" }]);
	});

	test("a server switch while registering the device does not save or publish the stale registration", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar({
			...ports,
			registerDevice: (request) => {
				state.activeServerId = OTHER_SERVER;
				return ports.registerDevice(request);
			},
		});

		await registrar.sync(TARGET);

		expect(state.registerRequests).toHaveLength(1);
		expect(state.saved).toBeUndefined();
		expect(state.statuses).toEqual([{ kind: "registering" }]);
	});

	test("a profile switch while fetching the token aborts the registration without publishing a stale status", async () => {
		const { state, ports } = fakePorts();
		const originalFetchToken = ports.fetchToken;
		const registrar = createPushRegistrar({
			...ports,
			fetchToken: () => {
				state.activeProfileId = "profile-b";
				return originalFetchToken();
			},
		});

		await registrar.sync(TARGET);

		expect(state.registerRequests).toEqual([]);
		expect(state.saved).toBeUndefined();
		expect(state.statuses).toEqual([{ kind: "registering" }]);
	});

	test("a profile switch while registering the device does not save or publish the stale registration", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar({
			...ports,
			registerDevice: (request) => {
				state.activeProfileId = "profile-b";
				return ports.registerDevice(request);
			},
		});

		await registrar.sync(TARGET);

		expect(state.registerRequests).toHaveLength(1);
		expect(state.saved).toBeUndefined();
		expect(state.statuses).toEqual([{ kind: "registering" }]);
	});

	test("a profile switch while removing the previous device aborts before saving or publishing", async () => {
		const previous: PushRegistration = { serverId: SERVER, profileId: "profile-a", token: "token-0", deviceId: "device-0" };
		const { state, ports } = fakePorts();
		state.saved = previous;
		const registrar = createPushRegistrar({
			...ports,
			unregisterDevice: (deviceId) => {
				const result = ports.unregisterDevice(deviceId);
				state.activeProfileId = "profile-b";
				return result;
			},
		});

		await registrar.sync(TARGET);

		expect(state.unregistered).toEqual(["device-0"]);
		expect(state.saved).toEqual(previous);
		expect(state.statuses).toEqual([{ kind: "registering" }]);
	});

	test("publishes registering before waiting for the token, so a saved registration is replaced immediately", async () => {
		const { state, ports } = fakePorts();
		const token = deferred<PushTokenResult>();
		const tokenRequested = deferred<void>();
		const registrar = createPushRegistrar({
			...ports,
			fetchToken: () => {
				tokenRequested.resolve();
				return token.promise;
			},
		});

		const sync = registrar.sync(TARGET);
		await tokenRequested.promise;

		expect(state.statuses).toEqual([{ kind: "registering" }]);

		token.resolve({ kind: "token", token: "token-1" });
		await sync;

		expect(state.statuses).toEqual([
			{ kind: "registering" },
			{ kind: "registered", serverId: SERVER, profileId: "profile-a", deviceId: "device-1" },
		]);
	});

	test("a profile switch while fetching a failed token does not publish the stale error or unsupported status", async () => {
		for (const tokenFailure of ["error", "unsupported"] as const) {
			const { state, ports } = fakePorts({ tokenFailure });
			const originalFetchToken = ports.fetchToken;
			const registrar = createPushRegistrar({
				...ports,
				fetchToken: () => {
					state.activeProfileId = "profile-b";
					return originalFetchToken();
				},
			});

			await registrar.sync(TARGET);

			expect(state.registerRequests).toEqual([]);
			expect(state.saved).toBeUndefined();
			expect(state.statuses).toEqual([{ kind: "registering" }]);
		}
	});

	test("a profile switch while the permission request is denied does not publish the stale refusal", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar({
			...ports,
			requestPermission: () => {
				state.activeProfileId = "profile-b";
				return Promise.resolve(false);
			},
		});

		await registrar.sync(TARGET);

		expect(state.registerRequests).toEqual([]);
		expect(state.saved).toBeUndefined();
		expect(state.statuses).toEqual([{ kind: "registering" }]);
	});

	test("a save failure after a profile switch reports no error for the new profile", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar({
			...ports,
			loadRegistration: () => {
				state.activeProfileId = "profile-b";
				return Promise.reject(new Error("storage unavailable"));
			},
		});

		await registrar.sync(TARGET);

		expect(state.registerRequests).toHaveLength(1);
		expect(state.saved).toBeUndefined();
		expect(state.statuses).toEqual([{ kind: "registering" }]);
	});

	test("a sync after a release supersedes the released target, so restoring it registers nothing extra", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);
		await registrar.release(SERVER);

		state.activeServerId = OTHER_SERVER;
		state.activeProfileId = "profile-b";
		await registrar.sync(OTHER_TARGET);
		await registrar.restore();

		expect(state.registerRequests).toHaveLength(2);
		expect(state.saved?.serverId).toBe(OTHER_SERVER);
	});
});

describe("releasing the registration", () => {
	test("gives up waiting for a removal that never answers, so sign-out is not held up", async () => {
		const registrar = {
			sync: () => Promise.resolve(),
			refresh: () => Promise.resolve(),
			retry: () => Promise.resolve(),
			release: () => new Promise<void>(noop),
			restore: () => Promise.resolve(),
		};
		const detach = attachPushRegistrar(registrar);
		try {
			const started = Date.now();
			await releasePushRegistration(SERVER, { waitMs: 20 });
			expect(Date.now() - started).toBeLessThan(1000);
		} finally {
			detach();
		}
	});

	test("passes the removal through when it answers in time", async () => {
		const { state, ports } = fakePorts();
		const registrar = createPushRegistrar(ports);
		await registrar.sync(TARGET);

		const detach = attachPushRegistrar(registrar);
		try {
			await releasePushRegistration(SERVER);
		} finally {
			detach();
		}

		expect(state.unregistered).toEqual(["device-1"]);
		expect(state.saved).toBeUndefined();
	});
});

describe("stored push registration record", () => {
	test("round-trips through serialization", () => {
		const record: PushRegistration = { serverId: SERVER, profileId: "profile-a", token: "token-1", deviceId: "device-1" };
		expect(parsePushRegistration(serializePushRegistration(record))).toEqual(record);
	});

	test("reads a record without a profile", () => {
		expect(parsePushRegistration(JSON.stringify({ serverId: SERVER, token: "token-1", deviceId: "device-1" }))).toEqual({
			serverId: SERVER,
			profileId: undefined,
			token: "token-1",
			deviceId: "device-1",
		});
	});

	test("rejects missing, malformed or incomplete records", () => {
		expect(parsePushRegistration(undefined)).toBeUndefined();
		expect(parsePushRegistration("not json")).toBeUndefined();
		expect(parsePushRegistration("[]")).toBeUndefined();
		expect(parsePushRegistration(JSON.stringify({ serverId: SERVER, deviceId: "device-1" }))).toBeUndefined();
		expect(parsePushRegistration(JSON.stringify({ serverId: SERVER, token: "", deviceId: "device-1" }))).toBeUndefined();
		expect(
			parsePushRegistration(JSON.stringify({ serverId: SERVER, token: "token-1", deviceId: "device-1", profileId: 7 })),
		).toBeUndefined();
	});
});

describe("stored pending removals", () => {
	test("round-trips every entry in order", () => {
		const removals: PendingPushRemoval[] = [
			{ serverId: SERVER, deviceId: "device-1" },
			{ serverId: OTHER_SERVER, deviceId: "device-2" },
		];
		expect(parsePendingRemovals(serializePendingRemovals(removals))).toEqual(removals);
	});

	test("reads nothing from a missing or malformed value and skips entries that are incomplete", () => {
		expect(parsePendingRemovals(undefined)).toEqual([]);
		expect(parsePendingRemovals("not json")).toEqual([]);
		expect(parsePendingRemovals(JSON.stringify({ serverId: SERVER, deviceId: "device-1" }))).toEqual([]);
		expect(
			parsePendingRemovals(
				JSON.stringify([{ serverId: SERVER, deviceId: "device-1" }, { serverId: SERVER }, { serverId: "", deviceId: "device-3" }, 7]),
			),
		).toEqual([{ serverId: SERVER, deviceId: "device-1" }]);
	});
});
