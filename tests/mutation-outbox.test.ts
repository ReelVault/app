import { describe, expect, test } from "bun:test";

import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";
import { QueryClient } from "@tanstack/react-query";

import {
	attemptWithOutbox,
	isConflictMutationError,
	isTransientMutationError,
	mergePlaybackProgress,
	MutationOutbox,
	parseOutbox,
	playbackProgressOperationKey,
	type PlaybackProgressOperationPayload,
	type QueuedOperation,
	type QueuedOperationDraft,
	serializeOutbox,
	watchedTitleOperationKey,
	watchlistOperationKey,
	withOwner,
} from "@/common/api/mutation-outbox";
import { withDefaultListState, withProgressRating } from "@/common/api/optimistic-updates";

import { InMemoryPersistentStore } from "./fixtures/in-memory-persistent-store";

const OWNER = "http://server#profile-1";

function createOutbox(store = new InMemoryPersistentStore()): MutationOutbox {
	let tick = 0;
	return new MutationOutbox(store, { now: () => ++tick, createId: () => `op-${++tick}` });
}

function watchlistOp(inDefaultList: boolean, owner = OWNER): Omit<Extract<QueuedOperation, { kind: "watchlist" }>, "id" | "queuedAt"> {
	return {
		key: watchlistOperationKey("meta-1"),
		owner,
		kind: "watchlist",
		payload: { metadataId: "meta-1", inDefaultList },
	};
}

describe("withOwner", () => {
	const drafts: QueuedOperationDraft[] = [
		{ key: "watchlist:meta-1", kind: "watchlist", payload: { metadataId: "meta-1", inDefaultList: true } },
		{ key: "rating:meta-1", kind: "rating", payload: { metadataId: "meta-1", rating: null } },
		{ key: "watched:meta-1", kind: "watched", payload: { ids: ["meta-1"], watched: false } },
		{ key: watchedTitleOperationKey("meta-1"), kind: "watched", payload: { metadataId: "meta-1", watched: true } },
		{ key: "playback-progress:file-1", kind: "playback-progress", payload: { mediaFileId: "file-1", position: 42 } },
		{
			key: "continue-watching:dismiss:meta-1",
			kind: "continue-watching",
			payload: { action: "dismiss", metadataId: "meta-1", mediaFileId: "file-1" },
		},
	];

	test("stamps the owner on every kind without mutating the draft", () => {
		for (const draft of drafts) {
			const before = structuredClone(draft);
			const stamped = withOwner(draft, OWNER);
			expect(stamped).toEqual({ ...before, owner: OWNER });
			expect(draft).toEqual(before);
			expect(stamped).not.toBe(draft);
		}
	});

	test("an unknown kind still throws, as the switches did", () => {
		const corrupt = { key: "bogus:1", kind: "bogus", payload: {} } as unknown as QueuedOperationDraft;
		expect(() => withOwner(corrupt, OWNER)).toThrow("Unknown queued operation kind");
	});

	test("enqueue stamps id and queuedAt from the injected factories, once per operation", async () => {
		let nowCalls = 0;
		let idCalls = 0;
		const outbox = new MutationOutbox(new InMemoryPersistentStore(), {
			now: () => {
				nowCalls += 1;
				return 4242;
			},
			createId: () => {
				idCalls += 1;
				return "op-42";
			},
		});

		const input = watchlistOp(true);
		const before = structuredClone(input);
		const operation = await outbox.enqueue(input);

		expect(operation).toEqual({ ...before, id: "op-42", queuedAt: 4242 });
		expect(input).toEqual(before);
		expect(nowCalls).toBe(1);
		expect(idCalls).toBe(1);
		expect(await outbox.peek()).toEqual([operation]);
	});
});

describe("MutationOutbox persistence", () => {
	test("queued operations survive a restart over the same store", async () => {
		const store = new InMemoryPersistentStore();
		await createOutbox(store).enqueue(watchlistOp(true));

		const restarted = createOutbox(store);
		const queued = await restarted.peek();
		expect(queued).toHaveLength(1);
		expect(queued[0]).toMatchObject({ kind: "watchlist", owner: OWNER, payload: { metadataId: "meta-1", inDefaultList: true } });
	});

	test("last write wins per key", async () => {
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true));
		await outbox.enqueue(watchlistOp(false));

		const queued = await outbox.peek();
		expect(queued).toHaveLength(1);
		expect(queued[0]?.kind).toBe("watchlist");
		if (queued[0]?.kind === "watchlist") expect(queued[0].payload.inDefaultList).toBe(false);
	});

	test("the same key under different owners queues one entry per owner", async () => {
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true));
		await outbox.enqueue(watchlistOp(false, "http://server#other-profile"));

		const queued = await outbox.peek();
		expect(queued).toHaveLength(2);
		expect(queued.map((operation) => operation.owner).toSorted()).toEqual([OWNER, "http://server#other-profile"].toSorted());
	});

	test("corrupt stored content reads as an empty outbox", () => {
		expect(parseOutbox("{not json")).toEqual([]);
		expect(parseOutbox('{"op":1}')).toEqual([]);
		expect(parseOutbox(JSON.stringify([null, { id: 1 }]))).toEqual([]);
	});

	test("a continue-watching operation parses with or without the legacy duration field", () => {
		const base = {
			id: "op-1",
			key: "continue-watching:watched:meta-1",
			owner: OWNER,
			queuedAt: 1,
			kind: "continue-watching" as const,
		};
		const current = { ...base, payload: { action: "watched" as const, metadataId: "meta-1", mediaFileId: "file-1" } };
		const legacy = {
			...base,
			id: "op-2",
			payload: { action: "watched" as const, metadataId: "meta-1", mediaFileId: "file-1", duration: 3600 },
		};
		const parsed = parseOutbox(JSON.stringify([current, legacy]));
		expect(parsed).toHaveLength(2);
		expect(parsed[0]).toEqual(current);
		// The legacy duration rides along unread; the parsed payload still describes the watched action.
		expect(parsed[1]).toMatchObject({
			kind: "continue-watching",
			payload: { action: "watched", metadataId: "meta-1", mediaFileId: "file-1" },
		});
	});

	test("a whole-series watched operation stores its metadataId and parses without concrete file ids", () => {
		const operation = {
			id: "op-series-watched",
			key: watchedTitleOperationKey("meta-1"),
			owner: OWNER,
			queuedAt: 1,
			kind: "watched" as const,
			payload: { metadataId: "meta-1", watched: true },
		};

		expect(parseOutbox(JSON.stringify([operation]))).toEqual([operation]);
		expect(parseOutbox(JSON.stringify([{ ...operation, payload: { watched: true } }]))).toEqual([]);
		expect(parseOutbox(JSON.stringify([{ ...operation, payload: { metadataId: "", watched: true } }]))).toEqual([]);
	});

	test("an operation stored before conflict attempts were counted still parses", () => {
		const legacy = {
			id: "op-legacy",
			key: watchlistOperationKey("meta-1"),
			owner: OWNER,
			queuedAt: 1,
			kind: "watchlist" as const,
			payload: { metadataId: "meta-1", inDefaultList: true },
		};

		const parsed = parseOutbox(JSON.stringify([legacy]));

		expect(parsed).toEqual([legacy]);
		expect(parsed[0]?.attempts).toBeUndefined();
	});

	test("a legacy stored operation starts counting conflicts when it replays", async () => {
		const store = new InMemoryPersistentStore();
		const legacy = {
			id: "op-legacy",
			key: watchlistOperationKey("meta-1"),
			owner: OWNER,
			queuedAt: 1,
			kind: "watchlist" as const,
			payload: { metadataId: "meta-1", inDefaultList: true },
		};
		await store.set("mutation-outbox.v1", JSON.stringify([legacy]));

		const outbox = createOutbox(store);
		expect(await outbox.recordAttempt(legacy.id, 409)).toBe(1);

		const [queued] = await outbox.peek();
		expect(queued).toMatchObject({ id: legacy.id, attempts: 1, lastStatus: 409 });
	});

	test("conflict attempts persist across a restart without touching other operations", async () => {
		const store = new InMemoryPersistentStore();
		const outbox = createOutbox(store);
		const conflicted = await outbox.enqueue(watchlistOp(true));
		const untouched = await outbox.enqueue({
			key: "rating:meta-1",
			owner: OWNER,
			kind: "rating",
			payload: { metadataId: "meta-1", rating: 2 },
		});

		expect(await outbox.recordAttempt(conflicted.id, 409)).toBe(1);
		expect(await outbox.recordAttempt(conflicted.id, 409)).toBe(2);

		const queued = await createOutbox(store).peek();
		expect(queued.find((operation) => operation.id === conflicted.id)).toMatchObject({ attempts: 2, lastStatus: 409 });
		const other = queued.find((operation) => operation.id === untouched.id);
		expect(other).toMatchObject({ kind: "rating" });
		expect(other?.attempts).toBeUndefined();
	});

	test("recording an attempt never writes through to a newer operation with the same key", async () => {
		const outbox = createOutbox();
		const replaced = await outbox.enqueue(watchlistOp(true));
		await outbox.enqueue(watchlistOp(false));

		expect(await outbox.recordAttempt(replaced.id, 409)).toBeUndefined();

		const [queued] = await outbox.peek();
		expect(queued?.attempts).toBeUndefined();
		if (queued?.kind === "watchlist") expect(queued.payload.inDefaultList).toBe(false);
	});

	test("serializes and parses back", async () => {
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true));
		const queued = await outbox.peek();
		expect(parseOutbox(serializeOutbox(queued))).toEqual(queued);
	});
});

describe("MutationOutbox flush", () => {
	test("replays queued operations once and removes them", async () => {
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true));
		const delivered: string[] = [];

		const result = await outbox.flush((operation) => {
			delivered.push(operation.id);
			return Promise.resolve();
		}, OWNER);

		expect(result).toEqual({ flushed: 1, remaining: 0 });
		expect(delivered).toHaveLength(1);
		expect(await outbox.peek()).toEqual([]);
	});

	test("a second flush does not replay delivered operations again", async () => {
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true));
		let calls = 0;
		const handler = (): Promise<void> => {
			calls += 1;
			return Promise.resolve();
		};

		await outbox.flush(handler, OWNER);
		await outbox.flush(handler, OWNER);
		expect(calls).toBe(1);
	});

	test("concurrent flushes share one flight instead of duplicating delivery", async () => {
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true));
		let calls = 0;
		let release: (() => void) | undefined;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const handler = async (): Promise<void> => {
			calls += 1;
			await gate;
		};

		const first = outbox.flush(handler, OWNER);
		const second = outbox.flush(handler, OWNER);
		release?.();
		await Promise.all([first, second]);

		expect(calls).toBe(1);
		expect(await outbox.peek()).toEqual([]);
	});

	test("a failed replay stops the flush and keeps the operation queued", async () => {
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true));
		await outbox.enqueue({
			key: "rating:meta-1",
			owner: OWNER,
			kind: "rating",
			payload: { metadataId: "meta-1", rating: 2 },
		});
		let calls = 0;

		const failed = await outbox.flush(() => {
			calls += 1;
			return Promise.reject(new NetworkError("offline", "http://server"));
		}, OWNER);
		expect(failed).toEqual({ flushed: 0, remaining: 2 });
		expect(calls).toBe(1);

		const recovered = await outbox.flush(() => {
			calls += 1;
			return Promise.resolve();
		}, OWNER);
		expect(recovered).toEqual({ flushed: 2, remaining: 0 });
		expect(calls).toBe(3);
		expect(await outbox.peek()).toEqual([]);
	});

	test("only the owning identity replays its operations", async () => {
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true, "http://server#other-profile"));

		const result = await outbox.flush(() => Promise.reject(new Error("must not run")), OWNER);

		expect(result).toEqual({ flushed: 0, remaining: 0 });
		expect(await outbox.peek()).toHaveLength(1);
	});

	test("concurrent flushes for different owners do not join one flight", async () => {
		const other = "http://server#other-profile";
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true));
		await outbox.enqueue(watchlistOp(false, other));
		let releaseGate: (() => void) | undefined;
		const gate = new Promise<void>((resolve) => {
			releaseGate = resolve;
		});
		const delivered: string[] = [];

		const flightA = outbox.flush(async (operation) => {
			delivered.push(operation.owner);
			await gate;
		}, OWNER);
		const flightB = outbox.flush((operation) => {
			delivered.push(operation.owner);
			return Promise.resolve();
		}, other);

		// B completes while A is still blocked: it did not join A's flight.
		expect(await flightB).toEqual({ flushed: 1, remaining: 0 });
		releaseGate?.();
		expect(await flightA).toEqual({ flushed: 1, remaining: 0 });
		expect(delivered.toSorted()).toEqual([OWNER, other].toSorted());
		expect(await outbox.peek()).toEqual([]);
	});

	test("a flush stops before the next operation when the owner is no longer current", async () => {
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true));
		await outbox.enqueue({
			key: "rating:meta-1",
			owner: OWNER,
			kind: "rating",
			payload: { metadataId: "meta-1", rating: 2 },
		});
		let stillCurrent = true;
		let calls = 0;

		const result = await outbox.flush(
			() => {
				calls += 1;
				stillCurrent = false;
				return Promise.resolve();
			},
			OWNER,
			() => stillCurrent,
		);

		expect(result).toEqual({ flushed: 1, remaining: 1 });
		expect(calls).toBe(1);
		const queued = await outbox.peek();
		expect(queued).toHaveLength(1);
		expect(queued[0]?.kind).toBe("rating");
	});

	test("a write landing during its own replay is kept for the next flush", async () => {
		const outbox = createOutbox();
		await outbox.enqueue(watchlistOp(true));

		const result = await outbox.flush(async () => {
			await outbox.enqueue(watchlistOp(false));
		}, OWNER);

		expect(result).toEqual({ flushed: 0, remaining: 1 });
		const queued = await outbox.peek();
		expect(queued).toHaveLength(1);
		if (queued[0]?.kind === "watchlist") expect(queued[0].payload.inDefaultList).toBe(false);
	});
});

describe("playback progress coalescing", () => {
	test("merge keeps the latest position and the newest stream preferences", () => {
		const merged = mergePlaybackProgress(
			{ mediaFileId: "file-1", position: 900, subtitleId: "sub-a" },
			{ mediaFileId: "file-1", position: 120, audioStreamIndex: 1 },
		);
		expect(merged).toEqual({ mediaFileId: "file-1", position: 120, audioStreamIndex: 1, subtitleId: "sub-a" });
	});

	test("queued progress writes coalesce to the latest position per file", async () => {
		const outbox = createOutbox();
		await outbox.enqueueProgress({ mediaFileId: "file-1", position: 300 }, OWNER);
		await outbox.enqueueProgress({ mediaFileId: "file-1", position: 450 }, OWNER);
		await outbox.enqueueProgress({ mediaFileId: "file-1", position: 120 }, OWNER);
		await outbox.enqueueProgress({ mediaFileId: "file-2", position: 10 }, OWNER);

		const queued = await outbox.peek();
		expect(queued).toHaveLength(2);
		const progress = queued.filter((operation) => operation.kind === "playback-progress");
		expect(progress.map((operation) => operation.key).toSorted()).toEqual([
			playbackProgressOperationKey("file-1"),
			playbackProgressOperationKey("file-2"),
		]);
		const fileOne = progress.find((operation) => operation.key === playbackProgressOperationKey("file-1"));
		if (fileOne?.kind === "playback-progress") expect(fileOne.payload.position).toBe(120);
	});

	test("replay sends one merged progress mutation per file", async () => {
		const outbox = createOutbox();
		await outbox.enqueueProgress({ mediaFileId: "file-1", position: 300 }, OWNER);
		await outbox.enqueueProgress({ mediaFileId: "file-1", position: 120 }, OWNER);
		await outbox.enqueueProgress({ mediaFileId: "file-2", position: 10 }, OWNER);

		const replayed: PlaybackProgressOperationPayload[] = [];
		const result = await outbox.flush((operation) => {
			if (operation.kind === "playback-progress") replayed.push(operation.payload);
			return Promise.resolve();
		}, OWNER);

		expect(result).toEqual({ flushed: 2, remaining: 0 });
		expect(replayed).toEqual([
			{ mediaFileId: "file-1", position: 120 },
			{ mediaFileId: "file-2", position: 10 },
		]);
	});

	test("progress writes under different owners never merge", async () => {
		const other = "http://server#other-profile";
		const outbox = createOutbox();
		await outbox.enqueueProgress({ mediaFileId: "file-1", position: 300 }, OWNER);
		await outbox.enqueueProgress({ mediaFileId: "file-1", position: 120 }, other);

		const queued = await outbox.peek();
		expect(queued).toHaveLength(2);
		const byOwner = new Map(queued.map((operation) => [operation.owner, operation]));
		const own = byOwner.get(OWNER);
		const foreign = byOwner.get(other);
		if (own?.kind === "playback-progress") expect(own.payload.position).toBe(300);
		if (foreign?.kind === "playback-progress") expect(foreign.payload.position).toBe(120);
	});
});

describe("attemptWithOutbox", () => {
	test("a transient failure queues the operation and resolves", async () => {
		let queued = 0;
		const result = await attemptWithOutbox(
			() => Promise.reject(new NetworkError("offline", "http://server")),
			() => {
				queued += 1;
				return Promise.resolve();
			},
		);
		expect(result).toBeUndefined();
		expect(queued).toBe(1);
	});

	test("a conflict failure queues for replay instead of throwing", async () => {
		let queued = 0;
		const conflict = new ReelVaultError(409, "Conflict", { code: "conflict" }, "http://server");
		const result = await attemptWithOutbox(
			() => Promise.reject(conflict),
			() => {
				queued += 1;
				return Promise.resolve();
			},
		);
		expect(result).toBeUndefined();
		expect(queued).toBe(1);
	});

	test("a definitive conflict failure throws and never queues", async () => {
		let queued = 0;
		const duplicate = new ReelVaultError(409, "Conflict", { code: "playlists.item_duplicate" }, "http://server");
		await expect(
			attemptWithOutbox(
				() => Promise.reject(duplicate),
				() => {
					queued += 1;
					return Promise.resolve();
				},
			),
		).rejects.toBe(duplicate);
		expect(queued).toBe(0);
	});

	test("a definitive failure throws and never queues", async () => {
		let queued = 0;
		const refused = new ReelVaultError(400, "Bad Request", { code: "validation" }, "http://server");
		await expect(
			attemptWithOutbox(
				() => Promise.reject(refused),
				() => {
					queued += 1;
					return Promise.resolve();
				},
			),
		).rejects.toBe(refused);
		expect(queued).toBe(0);
	});

	test("a successful mutation returns its result and never queues", async () => {
		const result = await attemptWithOutbox(
			() => Promise.resolve("done"),
			() => Promise.reject(new Error("must not run")),
		);
		expect(result).toBe("done");
	});
});

describe("isTransientMutationError", () => {
	test("network, timeout and retryable server answers are transient", () => {
		expect(isTransientMutationError(new NetworkError("x", "http://server"))).toBe(true);
		expect(isTransientMutationError(new TimeoutError("http://server", 1_000))).toBe(true);
		expect(isTransientMutationError(new ReelVaultError(503, "Down", null, "http://server"))).toBe(true);
		expect(isTransientMutationError(new ReelVaultError(429, "Slow down", null, "http://server"))).toBe(true);
	});

	test("session expiry, a transient conflict and locked answers stay queued for a later replay", () => {
		expect(isTransientMutationError(new ReelVaultError(401, "Unauthorized", null, "http://server"))).toBe(true);
		expect(isTransientMutationError(new ReelVaultError(409, "Conflict", { code: "conflict" }, "http://server"))).toBe(true);
		expect(isTransientMutationError(new ReelVaultError(423, "Locked", null, "http://server"))).toBe(true);
		expect(isTransientMutationError(new ReelVaultError(500, "Internal", null, "http://server"))).toBe(true);
		expect(isTransientMutationError(new ReelVaultError(429, "Slow down", null, "http://server"))).toBe(true);
	});

	test("a conflict is bounded only when it has no definitive server code", () => {
		const generic = new ReelVaultError(409, "Conflict", { code: "conflict" }, "http://server");
		const streamLimit = new ReelVaultError(409, "Conflict", { code: "stream.limit_reached" }, "http://server");
		const duplicate = new ReelVaultError(409, "Conflict", { code: "playlists.item_duplicate" }, "http://server");
		const full = new ReelVaultError(409, "Conflict", { code: "playlists.item_limit_reached" }, "http://server");

		expect(isConflictMutationError(generic)).toBe(true);
		expect(isConflictMutationError(streamLimit)).toBe(true);
		expect(isConflictMutationError(duplicate)).toBe(false);
		expect(isConflictMutationError(full)).toBe(false);
		expect(isTransientMutationError(duplicate)).toBe(false);
		expect(isTransientMutationError(full)).toBe(false);
	});

	test("only conflicts enter the bounded conflict branch", () => {
		expect(isConflictMutationError(new ReelVaultError(401, "Unauthorized", null, "http://server"))).toBe(false);
		expect(isConflictMutationError(new ReelVaultError(423, "Locked", null, "http://server"))).toBe(false);
		expect(isConflictMutationError(new ReelVaultError(429, "Slow down", null, "http://server"))).toBe(false);
		expect(isConflictMutationError(new ReelVaultError(500, "Internal", null, "http://server"))).toBe(false);
	});

	test("forbidden, missing and unprocessable answers are definitive", () => {
		expect(isTransientMutationError(new ReelVaultError(403, "Forbidden", null, "http://server"))).toBe(false);
		expect(isTransientMutationError(new ReelVaultError(422, "Unprocessable", null, "http://server"))).toBe(false);
	});

	test("request timeout, early hints and service unavailable are transient", () => {
		expect(isTransientMutationError(new ReelVaultError(408, "Request Timeout", null, "http://server"))).toBe(true);
		expect(isTransientMutationError(new ReelVaultError(425, "Too Early", null, "http://server"))).toBe(true);
	});

	test("other server verdicts are definitive", () => {
		expect(isTransientMutationError(new ReelVaultError(400, "Bad", null, "http://server"))).toBe(false);
		expect(isTransientMutationError(new ReelVaultError(404, "Gone", null, "http://server"))).toBe(false);
	});
});

describe("optimistic updates", () => {
	test("a watchlist toggle rewrites the cached details state", () => {
		const details: { id: string; state: { inDefaultList: boolean; status: string } } = {
			id: "m1",
			state: { inDefaultList: false, status: "unwatched" },
		};
		expect(withDefaultListState(details, true)).toEqual({
			id: "m1",
			state: { inDefaultList: true, status: "unwatched" },
		});
		expect(withDefaultListState(undefined, true)).toBeUndefined();
	});

	test("a failed mutation rolls the cache back to its snapshot", () => {
		const client = new QueryClient();
		const key = ["details", "meta-1", "progress"] as const;
		const before = { rating: 1, isWatched: false };
		client.setQueryData(key, before);

		// onMutate: apply the optimistic rating, snapshot taken first.
		client.setQueryData(key, withProgressRating(client.getQueryData(key), 2));
		expect(client.getQueryData<{ rating: number | null }>(key)?.rating).toBe(2);

		// onError: restore the snapshot.
		client.setQueryData(key, before);
		expect(client.getQueryData(key)).toEqual(before);
	});
});
