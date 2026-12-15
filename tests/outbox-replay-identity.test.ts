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
// Deliberately slow secure-store writes: listeners are only notified after the write lands,
// so the identity already changed in memory while subscribers have not heard about it yet.
let secureStoreWriteDelayMs = 0;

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
	setItemAsync: async (key: string, value: string) => {
		if (secureStoreWriteDelayMs > 0) {
			await new Promise<void>((resolve) => {
				setTimeout(resolve, secureStoreWriteDelayMs);
			});
		}
		keychain.set(key, value);
	},
	deleteItemAsync: (key: string) => {
		keychain.delete(key);
		return Promise.resolve();
	},
}));

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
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
const { continueWatchingOperationKey, playbackProgressOperationKey } = await import("@/common/api/mutation-outbox");
const { enqueueOperation, flushMutationOutbox } = await import("@/common/api/outbox-runtime");
const { useToastStore } = await import("@/common/lib/toast-store");
const { sessionController, setUnauthorizedHandler } = await import("@/common/api/runtime");

const SERVER = "http://192.168.1.10:3030";

beforeEach(async () => {
	for (const server of sessionController.listServers()) {
		await sessionController.removeServer(server.id);
	}
	requests.length = 0;
	useToastStore.getState().dismiss();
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

	test("a 401 during replay keeps the operations queued when the revocation write is slow", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		await enqueueOperation({
			key: playbackProgressOperationKey("file-1"),
			kind: "playback-progress",
			payload: { mediaFileId: "file-1", position: 120 },
		});
		await enqueueOperation({
			key: "rating:meta-9",
			kind: "rating",
			payload: { metadataId: "meta-9", rating: 4 },
		});

		// Mirror the session store's revocation: the jar clears synchronously, listeners hear
		// about it only once the (slow) write lands — after the 401 error is classified.
		setUnauthorizedHandler((requestUrl) => {
			if (requestUrl.startsWith("http") && !sessionController.isSameOrigin(requestUrl)) return;
			detach(sessionController.clearSession({ rollbackOnFailure: false }));
		});
		secureStoreWriteDelayMs = 50;
		respond = () => Response.json({ code: "auth.session_expired" }, { status: 401 });

		try {
			const result = await flushMutationOutbox();
			// The expired session is not a definitive refusal of these operations: both stay
			// queued for the owner they belong to instead of the first one being dropped.
			expect(result).toEqual({ flushed: 0, remaining: 2 });
			expect(requests).toHaveLength(1);
		} finally {
			secureStoreWriteDelayMs = 0;
			setUnauthorizedHandler(undefined);
		}

		// After signing back in under the same profile both operations replay.
		await sessionController.setSessionToken("tok-fresh");
		await sessionController.setProfile("profile-1");
		requests.length = 0;
		respond = () => Response.json({ id: "entry-1" });

		const replayed = await flushMutationOutbox();
		expect(replayed).toEqual({ flushed: 2, remaining: 0 });
		expect(requests).toHaveLength(2);
	}, 10_000);

	test("a queued continue-watching watched action replays as bulk watched-history, not a progress sentinel", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		await enqueueOperation({
			key: continueWatchingOperationKey("watched", "meta-1"),
			kind: "continue-watching",
			payload: { action: "watched", metadataId: "meta-1", mediaFileId: "file-1" },
		});
		respond = () => Response.json({ updated: 1 });

		const result = await flushMutationOutbox();

		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(requests).toHaveLength(1);
		expect(requests[0]?.method).toBe("POST");
		expect(requests[0]?.url).toContain("/me/watched-history/bulk-create");
	}, 10_000);

	test("a definitive 403 during replay drops its operation with a visible signal and the flush continues", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		await enqueueOperation({
			key: "rating:meta-9",
			kind: "rating",
			payload: { metadataId: "meta-9", rating: 4 },
		});
		await enqueueOperation({
			key: playbackProgressOperationKey("file-1"),
			kind: "playback-progress",
			payload: { mediaFileId: "file-1", position: 120 },
		});
		respond = (request) =>
			request.url.includes("/ratings") ? Response.json({ code: "forbidden" }, { status: 403 }) : Response.json({ id: "entry-1" });

		const result = await flushMutationOutbox();

		// The refused rating is dropped (and surfaced), the progress write behind it still replays.
		expect(result).toEqual({ flushed: 2, remaining: 0 });
		expect(requests).toHaveLength(2);
		expect(useToastStore.getState().toast?.variant).toBe("error");
	}, 10_000);

	test("a 409 during replay keeps the operation queued for the next flush", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		await enqueueOperation({
			key: playbackProgressOperationKey("file-1"),
			kind: "playback-progress",
			payload: { mediaFileId: "file-1", position: 120 },
		});
		respond = () => Response.json({ code: "conflict" }, { status: 409 });

		const conflicted = await flushMutationOutbox();
		expect(conflicted).toEqual({ flushed: 0, remaining: 1 });
		expect(useToastStore.getState().toast).toBeUndefined();

		respond = () => Response.json({ id: "entry-1" });
		const replayed = await flushMutationOutbox();
		expect(replayed).toEqual({ flushed: 1, remaining: 0 });
	}, 10_000);
});
