import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

const keychain = new Map<string, string>();
const kvEntries = new Map<string, string>();

interface RecordedRequest {
	method: string;
	url: string;
	cookie: string | null;
	body: string | null;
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
			body: typeof init?.body === "string" ? init.body : null,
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
const {
	continueWatchingOperationKey,
	MAX_QUEUED_CONFLICT_ATTEMPTS,
	playbackProgressOperationKey,
	watchedOperationKey,
	watchedTitleOperationKey,
} = await import("@/common/api/mutation-outbox");
const { enqueueOperation, flushMutationOutbox } = await import("@/common/api/outbox-runtime");
const { useToastStore } = await import("@/common/lib/toast-store");
const { sessionController, setUnauthorizedHandler } = await import("@/common/api/runtime");
const { queryClient } = await import("@/common/api/queries/query-client");
const { queryKeys } = await import("@/common/api/queries/query-keys");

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
	test("server URL normalization keeps queued operations matched to their owner server", async () => {
		await sessionController.addServer("HTTP://192.168.1.10:3030/");
		const repeatedId = await sessionController.addServer("http://192.168.1.10:3030");
		expect(repeatedId).toBeDefined();
		expect(sessionController.listServers()).toHaveLength(1);
		expect(sessionController.serverUrl).toBe(SERVER);

		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		await enqueueOperation({
			key: playbackProgressOperationKey("file-1"),
			kind: "playback-progress",
			payload: { mediaFileId: "file-1", position: 120 },
		});
		respond = () => Response.json({ id: "entry-1" });

		const result = await flushMutationOutbox();

		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(requests).toHaveLength(1);
		expect(requests[0]?.url).toBe(`${SERVER}/v1/me/playback-progress/file-1`);
	}, 10_000);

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

	test("a replayed continue-watching reset invalidates the title's series progress", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		queryClient.clear();
		queryClient.setQueryData(queryKeys.seriesProgress("meta-reset-1"), { watched: 1, total: 2 });
		queryClient.setQueryData(queryKeys.seriesProgress("meta-other"), { watched: 0, total: 1 });
		await enqueueOperation({
			key: continueWatchingOperationKey("reset", "meta-reset-1"),
			kind: "continue-watching",
			payload: { action: "reset", metadataId: "meta-reset-1", mediaFileId: "file-1" },
		});
		respond = () => new Response(null, { status: 204 });

		const result = await flushMutationOutbox();
		await new Promise<void>((resolve) => {
			setTimeout(resolve, 0);
		});

		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(requests[0]?.method).toBe("DELETE");
		expect(requests[0]?.url).toContain("/me/playback-progress/file-1");
		expect(queryClient.getQueryState(queryKeys.seriesProgress("meta-reset-1"))?.isInvalidated).toBe(true);
		expect(queryClient.getQueryState(queryKeys.seriesProgress("meta-other"))?.isInvalidated).toBe(false);
	}, 10_000);

	test("a replayed continue-watching dismiss does not invalidate series progress", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		queryClient.clear();
		queryClient.setQueryData(queryKeys.seriesProgress("meta-dismiss-1"), { watched: 1, total: 2 });
		queryClient.setQueryData(queryKeys.continueWatching, { data: [] });
		await enqueueOperation({
			key: continueWatchingOperationKey("dismiss", "meta-dismiss-1"),
			kind: "continue-watching",
			payload: { action: "dismiss", metadataId: "meta-dismiss-1", mediaFileId: "file-1" },
		});
		respond = () => new Response(null, { status: 204 });

		const result = await flushMutationOutbox();
		await new Promise<void>((resolve) => {
			setTimeout(resolve, 0);
		});

		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(queryClient.getQueryState(queryKeys.seriesProgress("meta-dismiss-1"))?.isInvalidated).toBe(false);
		expect(queryClient.getQueryState(queryKeys.continueWatching)?.isInvalidated).toBe(true);
	}, 10_000);

	test("a replayed continue-watching watched action invalidates series progress", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		queryClient.clear();
		queryClient.setQueryData(queryKeys.seriesProgress("meta-watched-cw-1"), { watched: 1, total: 2 });
		await enqueueOperation({
			key: continueWatchingOperationKey("watched", "meta-watched-cw-1"),
			kind: "continue-watching",
			payload: { action: "watched", metadataId: "meta-watched-cw-1", mediaFileId: "file-1" },
		});
		respond = () => Response.json({ updated: 1 });

		const result = await flushMutationOutbox();
		await new Promise<void>((resolve) => {
			setTimeout(resolve, 0);
		});

		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(queryClient.getQueryState(queryKeys.seriesProgress("meta-watched-cw-1"))?.isInvalidated).toBe(true);
	}, 10_000);

	test("a queued whole-series watched toggle resolves the series' file ids and replays as bulk watched-history", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		await enqueueOperation({
			key: watchedTitleOperationKey("meta-1"),
			kind: "watched",
			payload: { metadataId: "meta-1", watched: true },
		});
		respond = (request) =>
			request.method === "GET" && request.url.includes("/episodes")
				? Response.json({
						data: [{ id: "ep-1", mediaFiles: [{ id: "file-1" }, { id: "file-2" }] }],
						page: 1,
						limit: 500,
						total: 1,
						totalPages: 1,
						hasMore: false,
					})
				: Response.json({ updated: 2 });

		const result = await flushMutationOutbox();

		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(requests).toHaveLength(2);
		expect(requests[0]?.method).toBe("GET");
		expect(requests[0]?.url).toContain("/episodes");
		expect(requests[0]?.url).toContain("metadataId=meta-1");
		expect(requests[1]?.method).toBe("POST");
		expect(requests[1]?.url).toContain("/me/watched-history/bulk-create");
	}, 10_000);

	test("a queued whole-series watched toggle with 501 files replays in contract-sized chunks", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		await enqueueOperation({
			key: watchedTitleOperationKey("meta-1"),
			kind: "watched",
			payload: { metadataId: "meta-1", watched: true },
		});
		const mediaFiles = Array.from({ length: 501 }, (_unused, index) => ({ id: `file-${index}` }));
		respond = (request) =>
			request.method === "GET" && request.url.includes("/episodes")
				? Response.json({
						data: [{ id: "ep-1", mediaFiles }],
						page: 1,
						limit: 500,
						total: 1,
						totalPages: 1,
						hasMore: false,
					})
				: Response.json({ updated: mediaFiles.length });

		const result = await flushMutationOutbox();

		const posts = requests.filter((request) => request.method === "POST");
		const chunks = posts.map((request) => (JSON.parse(request.body ?? "{}") as { ids: string[] }).ids);
		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(chunks.map((ids) => ids.length)).toEqual([500, 1]);
		expect(chunks.flat()).toEqual(mediaFiles.map((file) => file.id));
		expect(useToastStore.getState().toast).toBeUndefined();
	}, 10_000);

	test("a queued watched operation with concrete ids splits 501 files into contract-sized requests", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		const ids = Array.from({ length: 501 }, (_unused, index) => `file-${index}`);
		const { watchedOperationKey } = await import("@/common/api/mutation-outbox");
		await enqueueOperation({
			key: watchedOperationKey(ids),
			kind: "watched",
			payload: { ids, watched: false },
		});
		respond = () => Response.json({ updated: 1 });

		const result = await flushMutationOutbox();

		const posts = requests.filter((request) => request.method === "POST");
		const chunks = posts.map((request) => (JSON.parse(request.body ?? "{}") as { ids: string[] }).ids);
		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(posts.every((request) => request.url.includes("/me/watched-history/bulk-delete"))).toBe(true);
		expect(chunks.map((chunk) => chunk.length)).toEqual([500, 1]);
		expect(chunks.flat()).toEqual(ids);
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

	test("a 409 at the head of the queue is dropped after bounded attempts and the next operation replays", async () => {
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
			request.url.includes("/ratings") ? Response.json({ code: "conflict" }, { status: 409 }) : Response.json({ id: "entry-1" });

		for (let attempt = 1; attempt < MAX_QUEUED_CONFLICT_ATTEMPTS; attempt += 1) {
			const pending = await flushMutationOutbox();
			expect(pending).toEqual({ flushed: 0, remaining: 2 });
			expect(useToastStore.getState().toast).toBeUndefined();
		}

		// The last allowed conflict drops the poisoned rating with one visible error and
		// the progress write behind it still replays in the same flush.
		const dropped = await flushMutationOutbox();
		expect(dropped).toEqual({ flushed: 2, remaining: 0 });
		expect(useToastStore.getState().toast?.variant).toBe("error");
		expect(requests.filter((request) => request.url.includes("/ratings"))).toHaveLength(MAX_QUEUED_CONFLICT_ATTEMPTS);
		expect(requests.filter((request) => request.url.includes("/me/playback-progress/file-1"))).toHaveLength(1);
	}, 10_000);

	test("one transient 409 then a success replays the operation once", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		await enqueueOperation({
			key: "rating:meta-9",
			kind: "rating",
			payload: { metadataId: "meta-9", rating: 4 },
		});
		let conflicted = false;
		respond = () => {
			if (conflicted) return Response.json({ id: "rating-1" });
			conflicted = true;
			return Response.json({ code: "conflict" }, { status: 409 });
		};

		const first = await flushMutationOutbox();
		expect(first).toEqual({ flushed: 0, remaining: 1 });
		expect(useToastStore.getState().toast).toBeUndefined();

		const second = await flushMutationOutbox();
		expect(second).toEqual({ flushed: 1, remaining: 0 });
		expect(useToastStore.getState().toast).toBeUndefined();
		expect(requests).toHaveLength(2);
	}, 10_000);

	test("a definitive conflict code drops its operation with a visible error and the flush continues", async () => {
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
			request.url.includes("/ratings")
				? Response.json({ code: "playlists.item_duplicate" }, { status: 409 })
				: Response.json({ id: "entry-1" });

		const result = await flushMutationOutbox();

		expect(result).toEqual({ flushed: 2, remaining: 0 });
		expect(useToastStore.getState().toast?.variant).toBe("error");
		expect(requests).toHaveLength(2);
		expect(requests[1]?.url).toContain("/me/playback-progress/file-1");
	}, 10_000);

	test("a locked 423 keeps the operation queued beyond the conflict attempt bound", async () => {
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
			request.url.includes("/ratings") ? Response.json({ code: "profile.locked" }, { status: 423 }) : Response.json({ id: "entry-1" });

		for (let attempt = 0; attempt < MAX_QUEUED_CONFLICT_ATTEMPTS + 1; attempt += 1) {
			const locked = await flushMutationOutbox();
			expect(locked).toEqual({ flushed: 0, remaining: 2 });
		}
		expect(useToastStore.getState().toast).toBeUndefined();

		respond = () => Response.json({ id: "entry-1" });
		const replayed = await flushMutationOutbox();
		expect(replayed).toEqual({ flushed: 2, remaining: 0 });
	}, 10_000);

	test("a 5xx or 429 at the head keeps the operations queued beyond the conflict attempt bound", async () => {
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
		let failures = 0;
		respond = (request) => {
			if (!request.url.includes("/ratings")) return Response.json({ id: "entry-1" });
			failures += 1;
			return failures % 2 === 0
				? Response.json({ code: "rate_limited" }, { status: 429 })
				: Response.json({ code: "internal" }, { status: 500 });
		};

		for (let attempt = 0; attempt < MAX_QUEUED_CONFLICT_ATTEMPTS + 1; attempt += 1) {
			const kept = await flushMutationOutbox();
			expect(kept).toEqual({ flushed: 0, remaining: 2 });
		}
		expect(useToastStore.getState().toast).toBeUndefined();
		expect(requests.some((request) => request.url.includes("/me/playback-progress/file-1"))).toBe(false);

		respond = () => Response.json({ id: "entry-1" });
		const replayed = await flushMutationOutbox();
		expect(replayed).toEqual({ flushed: 2, remaining: 0 });
		expect(requests.filter((request) => request.url.includes("/me/playback-progress/file-1"))).toHaveLength(1);
	}, 10_000);

	test("a replayed whole-series watched operation invalidates its details and metadata-state caches", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		queryClient.clear();
		queryClient.setQueryData(queryKeys.details("meta-watched-1"), { id: "meta-watched-1", state: { status: "unwatched" } });
		queryClient.setQueryData([...queryKeys.details("meta-watched-1"), "progress"], { progress: undefined });
		queryClient.setQueryData(queryKeys.details("meta-other"), { id: "meta-other", state: { status: "unwatched" } });
		queryClient.setQueryData([...queryKeys.metadataStates, "meta-watched-1"], { data: [] });
		queryClient.setQueryData(queryKeys.continueWatching, { data: [] });
		await enqueueOperation({
			key: watchedTitleOperationKey("meta-watched-1"),
			kind: "watched",
			payload: { metadataId: "meta-watched-1", watched: true },
		});
		respond = (request) =>
			request.method === "GET" && request.url.includes("/episodes")
				? Response.json({
						data: [{ id: "ep-1", mediaFiles: [{ id: "file-1" }] }],
						page: 1,
						limit: 500,
						total: 1,
						totalPages: 1,
						hasMore: false,
					})
				: Response.json({ updated: 1 });

		const result = await flushMutationOutbox();

		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(queryClient.getQueryState(queryKeys.details("meta-watched-1"))?.isInvalidated).toBe(true);
		expect(queryClient.getQueryState([...queryKeys.details("meta-watched-1"), "progress"])?.isInvalidated).toBe(true);
		expect(queryClient.getQueryState(queryKeys.details("meta-other"))?.isInvalidated).toBe(false);
		expect(queryClient.getQueryState([...queryKeys.metadataStates, "meta-watched-1"])?.isInvalidated).toBe(true);
		expect(queryClient.getQueryState(queryKeys.continueWatching)?.isInvalidated).toBe(true);
	}, 10_000);

	test("a replayed watched operation with only file ids invalidates the whole details subtree and metadata states", async () => {
		await sessionController.addServer(SERVER);
		await sessionController.applySetCookie("better-auth.session_token=tok; Path=/");
		await sessionController.applySetCookie("current_profile_id=profile-1; Path=/");
		queryClient.clear();
		queryClient.setQueryData(queryKeys.details("meta-watched-2"), { id: "meta-watched-2", state: { status: "unwatched" } });
		queryClient.setQueryData([...queryKeys.metadataStates, "meta-watched-2"], { data: [] });
		await enqueueOperation({
			key: watchedOperationKey(["file-9"]),
			kind: "watched",
			payload: { ids: ["file-9"], watched: true },
		});
		respond = () => Response.json({ updated: 1 });

		const result = await flushMutationOutbox();

		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(queryClient.getQueryState(queryKeys.details("meta-watched-2"))?.isInvalidated).toBe(true);
		expect(queryClient.getQueryState([...queryKeys.metadataStates, "meta-watched-2"])?.isInvalidated).toBe(true);
	}, 10_000);
});
