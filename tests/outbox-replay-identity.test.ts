import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

const keychain = new Map<string, string>();
const kvEntries = new Map<string, string>();

interface RecordedRequest {
	method: string;
	url: string;
	cookie: string | null;
}

const requests: RecordedRequest[] = [];
let respond: (request: RecordedRequest) => Response = () => Response.json({ code: "not.found" }, { status: 404 });

function urlOf(input: RequestInfo | URL): string {
	if (typeof input === "string") return input;
	if (input instanceof URL) return input.href;
	return input.url;
}

const originalFetch = globalThis.fetch;
globalThis.fetch = Object.assign(
	(input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		const request: RecordedRequest = {
			method: init?.method ?? "GET",
			url: urlOf(input),
			cookie: new Headers(init?.headers).get("cookie"),
		};
		requests.push(request);
		return Promise.resolve(respond(request));
	},
	{ preconnect: () => undefined },
);

await mock.module("expo-secure-store", () => ({
	WHEN_UNLOCKED_THIS_DEVICE_ONLY: "whenUnlockedThisDeviceOnly",
	getItemAsync: (key: string) => Promise.resolve(keychain.get(key) ?? null),
	setItemAsync: (key: string, value: string) => {
		keychain.set(key, value);
		return Promise.resolve();
	},
	deleteItemAsync: (key: string) => {
		keychain.delete(key);
		return Promise.resolve();
	},
}));

await mock.module("react-native-mmkv", () => ({
	createMMKV: () => ({
		getString: (key: string) => kvEntries.get(key),
		set: (key: string, value: string) => {
			kvEntries.set(key, value);
		},
		remove: (key: string) => {
			kvEntries.delete(key);
		},
		getAllKeys: () => [...kvEntries.keys()],
	}),
}));

const { detach } = await import("@/common/lib/detach");
const { playbackProgressOperationKey } = await import("@/common/api/mutation-outbox");
const { enqueueOperation, flushMutationOutbox } = await import("@/common/api/outbox-runtime");
const { sessionController } = await import("@/common/api/runtime");

const SERVER = "http://192.168.1.10:3030";

beforeEach(async () => {
	for (const server of sessionController.listServers()) {
		await sessionController.removeServer(server.id);
	}
	requests.length = 0;
});

afterAll(() => {
	globalThis.fetch = originalFetch;
});

describe("outbox replay identity", () => {
	test("a profile switch during the SDK retry wait keeps the operation queued for its owner", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		// PUT is idempotent, so the SDK retries it after the Retry-After window.
		await enqueueOperation({
			key: playbackProgressOperationKey("file-1"),
			kind: "playback-progress",
			payload: { mediaFileId: "file-1", position: 120 },
		});

		let switched = false;
		respond = () => {
			if (switched) return Response.json({ id: "entry-1" });
			switched = true;
			// The switch lands while the SDK sleeps out the Retry-After window before resending.
			setTimeout(() => {
				detach(sessionController.setProfile("profile-2"));
			}, 20);
			return Response.json({ code: "rate_limited", message: "slow down" }, { status: 429, headers: { "Retry-After": "3" } });
		};

		const startedAt = Date.now();
		const result = await flushMutationOutbox();

		// The resend never happens: no request leaves under the new profile's cookies, the
		// flush settles promptly instead of sleeping out the server's window, and the
		// operation stays queued for the owner it was captured under.
		expect(result).toEqual({ flushed: 0, remaining: 1 });
		expect(Date.now() - startedAt).toBeLessThan(2500);
		expect(requests).toHaveLength(1);
		expect(requests[0]?.cookie).toContain("current_profile_id=profile-1");

		// Back under the owning profile the same operation replays normally.
		await sessionController.setProfile("profile-1");
		requests.length = 0;
		respond = () => Response.json({ id: "entry-1" });

		const replayed = await flushMutationOutbox();
		expect(replayed).toEqual({ flushed: 1, remaining: 0 });
		expect(requests).toHaveLength(1);
		expect(requests[0]?.cookie).toContain("current_profile_id=profile-1");
	}, 10_000);
});
