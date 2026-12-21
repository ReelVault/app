import { describe, expect, test } from "bun:test";

import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";

import type { PlaybackProgressOperationPayload } from "@/common/api/mutation-outbox";
import {
	markWatchedWithOutbox,
	type PlaybackProgressBody,
	playbackProgressBody,
	resolveHeartbeatSubtitleId,
	type SavePlaybackProgressDeps,
	savePlaybackProgressWithOutbox,
} from "@/common/features/player/playback-progress";

const transient = (): boolean => true;
const definitive = (): boolean => false;

interface SavedCall {
	mediaFileId: string;
	body: PlaybackProgressBody;
}

interface QueuedCall {
	payload: PlaybackProgressOperationPayload;
	owner: string;
}

function createDeps(overrides: Partial<SavePlaybackProgressDeps> = {}): {
	deps: SavePlaybackProgressDeps;
	saved: SavedCall[];
	queued: QueuedCall[];
	events: string[];
} {
	const saved: SavedCall[] = [];
	const queued: QueuedCall[] = [];
	const events: string[] = [];
	const deps: SavePlaybackProgressDeps = {
		currentOutboxOwner: () => {
			events.push("owner");
			return "http://server#profile-1";
		},
		updatePlaybackProgress: (mediaFileId, body) => {
			events.push("update");
			saved.push({ mediaFileId, body });
			return Promise.resolve();
		},
		queuePlaybackProgress: (payload, owner) => {
			events.push("queue");
			queued.push({ payload, owner });
			return Promise.resolve(undefined);
		},
		isTransientMutationError: transient,
		...overrides,
	};
	return { deps, saved, queued, events };
}

describe("resolveHeartbeatSubtitleId", () => {
	test("an explicit null (subtitles off) wins over the session's saved track", () => {
		expect(resolveHeartbeatSubtitleId(null, "subtitle-1")).toBeNull();
	});

	test("an absent override falls back to the session's saved track", () => {
		expect(resolveHeartbeatSubtitleId(undefined, "subtitle-1")).toBe("subtitle-1");
		expect(resolveHeartbeatSubtitleId(undefined, undefined)).toBeUndefined();
		expect(resolveHeartbeatSubtitleId(undefined, null)).toBeNull();
	});

	test("an explicit track wins over the session's saved track", () => {
		expect(resolveHeartbeatSubtitleId("subtitle-2", "subtitle-1")).toBe("subtitle-2");
		expect(resolveHeartbeatSubtitleId("subtitle-2", undefined)).toBe("subtitle-2");
	});
});

describe("playbackProgressBody", () => {
	test("skips the save until playback has reported a positive position", () => {
		expect(
			playbackProgressBody({ position: 0, hasReportedProgress: false, audioStreamIndex: null, subtitleId: undefined }),
		).toBeUndefined();
		expect(
			playbackProgressBody({ position: 120, hasReportedProgress: false, audioStreamIndex: null, subtitleId: undefined }),
		).toBeUndefined();
		expect(playbackProgressBody({ position: 0, hasReportedProgress: true, audioStreamIndex: null, subtitleId: undefined })).toBeUndefined();
	});

	test("saves the position together with the chosen audio and subtitle tracks", () => {
		expect(playbackProgressBody({ position: 42, hasReportedProgress: true, audioStreamIndex: 2, subtitleId: "sub-1" })).toEqual({
			position: 42,
			audioStreamIndex: 2,
			subtitleId: "sub-1",
		});
		expect(playbackProgressBody({ position: 42, hasReportedProgress: true, audioStreamIndex: null, subtitleId: undefined })).toEqual({
			position: 42,
		});
		expect(playbackProgressBody({ position: 42, hasReportedProgress: true, audioStreamIndex: 1, subtitleId: null })).toEqual({
			position: 42,
			audioStreamIndex: 1,
			subtitleId: null,
		});
	});
});

describe("savePlaybackProgressWithOutbox", () => {
	test("a successful save snapshots the owner, updates the server and queues nothing", async () => {
		const { deps, saved, queued, events } = createDeps();

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 42 });

		expect(saved).toEqual([{ mediaFileId: "file-1", body: { position: 42 } }]);
		expect(queued).toEqual([]);
		expect(events).toEqual(["owner", "update"]);
	});

	test("a transient failure queues the position under the owner snapshotted before the attempt", async () => {
		let owner = "http://server#profile-1";
		const queued: QueuedCall[] = [];
		const deps: SavePlaybackProgressDeps = {
			currentOutboxOwner: () => owner,
			updatePlaybackProgress: () => {
				owner = "http://server#profile-2";
				return Promise.reject(new Error("offline"));
			},
			queuePlaybackProgress: (payload, queuedOwner) => {
				queued.push({ payload, owner: queuedOwner });
				return Promise.resolve(undefined);
			},
			isTransientMutationError: transient,
		};

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 42, audioStreamIndex: 2, subtitleId: null });

		expect(queued).toEqual([
			{
				payload: { mediaFileId: "file-1", position: 42, audioStreamIndex: 2, subtitleId: null },
				owner: "http://server#profile-1",
			},
		]);
	});

	test("a transient failure without stream preferences queues only the position", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new Error("offline")),
		});

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 7 });

		expect(queued).toEqual([{ payload: { mediaFileId: "file-1", position: 7 }, owner: "http://server#profile-1" }]);
	});

	test("a null audio index is left out of the queued payload while a null subtitle choice is kept", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new Error("offline")),
		});

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 7, audioStreamIndex: null, subtitleId: null });

		expect(queued).toEqual([{ payload: { mediaFileId: "file-1", position: 7, subtitleId: null }, owner: "http://server#profile-1" }]);
	});

	test("a transient failure without a numeric position queues nothing", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new Error("offline")),
		});

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: null });

		expect(queued).toEqual([]);
	});

	test("a definitive refusal is dropped and never rejects", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new Error("rejected")),
			isTransientMutationError: definitive,
		});

		await expect(savePlaybackProgressWithOutbox(deps, "file-1", { position: 7 })).resolves.toBeUndefined();
		expect(queued).toEqual([]);
	});

	test("a failing outbox write is swallowed", async () => {
		const { deps } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new Error("offline")),
			queuePlaybackProgress: () => Promise.reject(new Error("store unavailable")),
		});

		await expect(savePlaybackProgressWithOutbox(deps, "file-1", { position: 7 })).resolves.toBeUndefined();
	});

	test("with the default classifier a 401 queues the position for replay after re-authentication", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new ReelVaultError(401, "Unauthorized", null, "http://server")),
			isTransientMutationError: undefined,
		});

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 7 });

		expect(queued).toEqual([{ payload: { mediaFileId: "file-1", position: 7 }, owner: "http://server#profile-1" }]);
	});

	test("with the default classifier a 403 refusal queues nothing", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new ReelVaultError(403, "Forbidden", null, "http://server")),
			isTransientMutationError: undefined,
		});

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 7 });

		expect(queued).toEqual([]);
	});

	test("the default classifier queues a network failure for replay", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new NetworkError("offline", "http://server")),
			isTransientMutationError: undefined,
		});

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 7 });

		expect(queued).toEqual([{ payload: { mediaFileId: "file-1", position: 7 }, owner: "http://server#profile-1" }]);
	});
});

describe("markWatchedWithOutbox", () => {
	test("a successful mark calls watched history once and queues nothing", async () => {
		const marked: string[][] = [];
		const queued: Array<{ ids: string[]; owner: string }> = [];

		await markWatchedWithOutbox(
			{
				bulkCreateWatchedHistory: (ids) => {
					marked.push(ids);
					return Promise.resolve({ updated: 1 });
				},
				queueWatched: (ids, owner) => {
					queued.push({ ids, owner });
					return Promise.resolve(undefined);
				},
				currentOutboxOwner: () => "http://server#profile-1",
			},
			"file-1",
		);

		expect(marked).toEqual([["file-1"]]);
		expect(queued).toEqual([]);
	});

	test("a transient failure queues the watched operation under the owner snapshotted before the attempt", async () => {
		let owner = "http://server#profile-1";
		const queued: Array<{ ids: string[]; owner: string }> = [];

		await markWatchedWithOutbox(
			{
				bulkCreateWatchedHistory: () => {
					owner = "http://server#profile-2";
					return Promise.reject(new TimeoutError("http://server", 1_000));
				},
				queueWatched: (ids, queuedOwner) => {
					queued.push({ ids, owner: queuedOwner });
					return Promise.resolve(undefined);
				},
				currentOutboxOwner: () => owner,
			},
			"file-1",
		);

		expect(queued).toEqual([{ ids: ["file-1"], owner: "http://server#profile-1" }]);
	});

	test("a definitive refusal is dropped and never rejects", async () => {
		const queued: Array<{ ids: string[]; owner: string }> = [];

		await expect(
			markWatchedWithOutbox(
				{
					bulkCreateWatchedHistory: () => Promise.reject(new ReelVaultError(403, "Forbidden", null, "http://server")),
					queueWatched: (ids, queuedOwner) => {
						queued.push({ ids, owner: queuedOwner });
						return Promise.resolve(undefined);
					},
					currentOutboxOwner: () => "http://server#profile-1",
				},
				"file-1",
			),
		).resolves.toBeUndefined();
		expect(queued).toEqual([]);
	});

	test("a failing outbox write is swallowed", async () => {
		await expect(
			markWatchedWithOutbox(
				{
					bulkCreateWatchedHistory: () => Promise.reject(new NetworkError("offline", "http://server")),
					queueWatched: () => Promise.reject(new Error("store unavailable")),
					currentOutboxOwner: () => "http://server#profile-1",
				},
				"file-1",
			),
		).resolves.toBeUndefined();
	});
});
